import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDaysIso, daysBetweenIso, todayIso } from "#/lib/dates";
import { overwriteGetLocale } from "#/paraglide/runtime";
import * as goal from "./overrides/features/goal/server/goal";
import * as measurements from "./overrides/features/measurements/server/measurements";
import * as photos from "./overrides/features/photos/server/photos";
import * as settings from "./overrides/features/settings/server/settings";
import * as weights from "./overrides/features/weights/server/weights";
import { createSampleState } from "./sample-data";
import { readState, reloadState, resetState, STORAGE_KEY } from "./store";
import { dropAllUploads, keepUpload } from "./uploads";

const PNG = new Uint8Array([
	0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);

beforeEach(() => {
	URL.createObjectURL = vi.fn(() => "blob:demo");
	URL.revokeObjectURL = vi.fn();
	resetState();
});

afterEach(() => {
	dropAllUploads();
	overwriteGetLocale(() => "en");
});

/**
 * Finds a day inside the sample history that has no entry.
 *
 * @returns A `YYYY-MM-DD` date.
 */
function freeDay(): string {
	const taken = new Set(readState().weights.map(({ date }) => date));
	let day = todayIso();
	while (taken.has(day)) day = addDaysIso(day, -1);
	return day;
}

/**
 * Uploads a tiny image the way the app does.
 *
 * @param details - Fields of the confirmation to change.
 * @returns The saved photo.
 */
async function upload(
	details: Partial<
		Parameters<typeof photos.confirmPhotoUpload>[0]["data"]
	> = {},
) {
	const file = new File([PNG], "photo.png", { type: "image/png" });
	const meta = { contentType: "image/png", sizeBytes: file.size } as const;
	const { key, url } = await photos.requestPhotoUpload({ data: meta });
	keepUpload(url, file);
	return photos.confirmPhotoUpload({
		data: { ...meta, key, takenOn: todayIso(), ...details },
	});
}

describe("sample data", () => {
	it.each(["2027-01-02", "2028-02-29", "2027-03-28"])(
		"ends on %s and is the same every time",
		(today) => {
			const state = createSampleState(today);
			const dates = state.weights.map(({ date }) => date);

			expect(dates.at(-1)).toBe(today);
			expect(new Set(dates).size).toBe(dates.length);
			expect([...dates].sort()).toEqual(dates);
			expect(createSampleState(today).weights.map((w) => w.weightKg)).toEqual(
				state.weights.map((w) => w.weightKg),
			);
		},
	);

	it("has no dates in the future", () => {
		const state = createSampleState();
		const now = new Date().toISOString();
		for (const { date, createdAt } of state.weights) {
			expect(date <= todayIso()).toBe(true);
			expect(createdAt <= now).toBe(true);
		}
		for (const { takenOn, createdAt } of state.photos) {
			expect(takenOn <= todayIso()).toBe(true);
			expect(createdAt <= now).toBe(true);
		}
	});

	it("covers about 14 months with one holiday gap", () => {
		const dates = createSampleState().weights.map(({ date }) => date);
		const gaps = dates
			.slice(1)
			.map((date, index) => daysBetweenIso(dates[index], date));

		expect(daysBetweenIso(dates[0], todayIso())).toBe(425);
		expect(dates.length).toBeGreaterThan(350);
		expect(gaps.filter((days) => days > 7)).toHaveLength(1);
	});

	it("links every photo to the entry of its day", () => {
		const { photos: rows, weights: entries } = createSampleState();
		const dayById = new Map(entries.map(({ id, date }) => [id, date]));
		expect(rows).toHaveLength(6);
		for (const photo of rows) {
			expect(dayById.get(photo.weightEntryId ?? "")).toBe(photo.takenOn);
		}
	});

	it("shows sample notes in the current language", async () => {
		const firstNote = async () => (await weights.listWeights()).at(-1)?.note;
		expect(await firstNote()).toBe("First day. Let's go!");
		overwriteGetLocale(() => "de");
		expect(await firstNote()).toBe("Erster Tag. Los geht’s!");
	});
});

describe("weights", () => {
	it("creates an entry and rejects a second one for the day", async () => {
		const data = { date: freeDay(), weightKg: 81.234, note: "New" };
		const created = await weights.createWeight({ data });

		expect(created).toMatchObject({ weightKg: 81.23, note: "New" });
		await expect(weights.createWeight({ data })).rejects.toMatchObject({
			code: "CONFLICT",
		});
		expect(
			(await weights.listWeights()).filter(({ date }) => date === data.date),
		).toHaveLength(1);
	});

	it("replaces an entry but never moves it onto another day", async () => {
		const [latest, previous] = await weights.listWeights();
		const updated = await weights.updateWeight({
			data: { id: latest.id, date: latest.date, weightKg: 80 },
		});
		expect(updated.weightKg).toBe(80);

		await expect(
			weights.updateWeight({
				data: { id: latest.id, date: previous.date, weightKg: 80 },
			}),
		).rejects.toMatchObject({ code: "CONFLICT" });
		await expect(
			weights.updateWeight({
				data: { id: "missing", date: latest.date, weightKg: 80 },
			}),
		).rejects.toMatchObject({ code: "NOT_FOUND" });
	});

	it("keeps, changes, and clears a note", async () => {
		const entry = (await weights.listWeights()).at(-1);
		if (!entry) throw new Error("No sample entry");
		const save = (note?: string | null) =>
			weights.updateWeight({
				data: { id: entry.id, date: entry.date, weightKg: 90, note },
			});

		expect((await save()).note).toBe(entry.note);
		expect((await save("Mine")).note).toBe("Mine");
		expect((await save(null)).note).toBeNull();
	});

	it("rejects values outside the limits", async () => {
		const date = freeDay();
		await expect(
			weights.createWeight({ data: { date, weightKg: 5 } }),
		).rejects.toThrow();
		await expect(
			weights.createWeight({
				data: { date: addDaysIso(todayIso(), 3), weightKg: 80 },
			}),
		).rejects.toThrow();
	});

	it("deletes an entry and links its photos again after undo", async () => {
		const [photo] = (await photos.listPhotosPage({ data: {} })).items;
		const id = photo.weightEntryId ?? "";

		expect(await weights.removeWeight({ data: { id } })).toEqual({
			removed: true,
		});
		expect(await weights.removeWeight({ data: { id } })).toEqual({
			removed: false,
		});
		const unlinked = await photos.getPhoto({ data: { id: photo.id } });
		expect(unlinked.weightEntryId).toBeNull();

		const restored = await weights.createWeight({
			data: { date: photo.takenOn, weightKg: 82 },
		});
		await photos.relinkPhotos({
			data: { photoIds: [photo.id], weightEntryId: restored.id },
		});
		const linked = await photos.getPhoto({ data: { id: photo.id } });
		expect(linked.weightEntryId).toBe(restored.id);
	});

	it("skips or replaces existing days in an import", async () => {
		const entries = [
			{ date: todayIso(), weightKg: 79 },
			{ date: freeDay(), weightKg: 84 },
		];
		expect(await weights.importWeights({ data: { entries } })).toEqual({
			created: 1,
			skipped: 1,
			updated: 0,
		});
		expect(
			await weights.importWeights({ data: { entries, mode: "update" } }),
		).toEqual({ created: 0, skipped: 0, updated: 2 });
		expect((await weights.listWeights())[0].weightKg).toBe(79);
	});

	it("pages through the whole history without gaps", async () => {
		const all = await weights.listWeights();
		const seen: string[] = [];
		let cursor: string | undefined;
		do {
			const page = await weights.listWeightsPage({
				data: { cursor, limit: 100 },
			});
			seen.push(...page.items.map(({ id }) => id));
			cursor = page.nextCursor ?? undefined;
		} while (cursor);
		expect(seen).toEqual(all.map(({ id }) => id));
	});

	it("filters by month and still knows the weight before it", async () => {
		const [, month] = await weights.listWeightMonths();
		const { items } = await weights.listWeightsPage({
			data: { month, order: "asc" },
		});
		const all = await weights.listWeights();
		const index = all.findIndex(({ id }) => id === items[0].id);

		expect(items.every(({ date }) => date.startsWith(month))).toBe(true);
		expect(items[0].previousWeightKg).toBe(all[index + 1].weightKg);
	});

	it("rejects a broken cursor", async () => {
		await expect(
			weights.listWeightsPage({ data: { cursor: "broken" } }),
		).rejects.toMatchObject({ code: "BAD_REQUEST" });
	});

	it("summarizes the history and a date range", async () => {
		const all = await weights.listWeights();
		const stats = await weights.getWeightStats();
		expect(stats).toMatchObject({
			count: all.length,
			latest: { date: todayIso() },
			min: { weightKg: Math.min(...all.map((entry) => entry.weightKg)) },
			max: { weightKg: Math.max(...all.map((entry) => entry.weightKg)) },
		});

		const range = await weights.listWeightsRange({
			data: { from: all[2].date },
		});
		expect(range.entries).toHaveLength(3);
		expect(range.anchorBefore?.id).toBe(all[3].id);
	});
});

describe("goals", () => {
	const input = { targetWeightKg: 78, startWeightKg: 82 };

	it("starts with one active and one finished goal", async () => {
		expect((await goal.listGoals()).map(({ status }) => status)).toEqual([
			"ACTIVE",
			"DONE",
		]);
	});

	it("changes the active goal in place", async () => {
		const before = await goal.getGoal();
		const saved = await goal.upsertGoal({ data: input });
		expect(saved).toMatchObject({ id: before?.id, targetWeightKg: 78 });
		expect(await goal.listGoals()).toHaveLength(2);
	});

	it("starts a new phase and keeps the old one", async () => {
		const before = await goal.getGoal();
		const next = await goal.startNewGoal({
			data: { ...input, type: "MAINTAIN" },
		});
		const all = await goal.listGoals();

		expect(next).toMatchObject({ status: "ACTIVE", bandKg: 1 });
		expect(all.map(({ id }) => id).slice(0, 2)).toEqual([next.id, before?.id]);
		expect(all[1]).toMatchObject({ status: "DONE" });
		expect(all[1].endedAt).not.toBeNull();
	});

	it("ends the goal once", async () => {
		expect(await goal.endGoal()).toEqual({ ended: true });
		expect(await goal.endGoal()).toEqual({ ended: false });
		expect(await goal.getGoal()).toBeNull();
		expect((await goal.upsertGoal({ data: input })).status).toBe("ACTIVE");
	});
});

describe("photos", () => {
	it("adds an uploaded photo", async () => {
		const photo = await upload({ angle: "BACK" });
		const page = await photos.listPhotosPage({ data: { angle: "BACK" } });

		expect(page.items[0]).toMatchObject({ id: photo.id, url: "blob:demo" });
		expect(await photos.listPhotoPickerOptions()).toHaveLength(7);
		expect((await photos.listPhotoDays())[0]).toEqual({
			date: todayIso(),
			count: 1,
			firstPhotoId: photo.id,
		});
	});

	it("does not add a repeated upload twice", async () => {
		const createdAt = new Date().toISOString();
		const first = await upload({ createdAt });
		expect((await upload({ createdAt })).id).toBe(first.id);
	});

	it("rejects missing files and files of another type", async () => {
		const meta = { contentType: "image/jpeg", sizeBytes: 12 } as const;
		const { key } = await photos.requestPhotoUpload({ data: meta });
		const data = { ...meta, key, takenOn: todayIso() };
		await expect(photos.confirmPhotoUpload({ data })).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
		keepUpload(key, new File([PNG], "fake.jpg", { type: "image/jpeg" }));
		await expect(photos.confirmPhotoUpload({ data })).rejects.toMatchObject({
			code: "INVALID",
		});
	});

	it("pages, edits, and deletes photos", async () => {
		const first = await photos.listPhotosPage({ data: { limit: 4 } });
		const second = await photos.listPhotosPage({
			data: { limit: 4, cursor: first.nextCursor ?? undefined },
		});
		expect([first.items.length, second.items.length]).toEqual([4, 2]);
		expect(second.nextCursor).toBeNull();

		const [{ id }] = first.items;
		const edited = await photos.updatePhotoDate({
			data: { id, takenOn: todayIso(), note: "Edited" },
		});
		expect(edited).toMatchObject({ takenOn: todayIso(), note: "Edited" });
		expect(
			await photos.listPhotosForDay({ data: { date: todayIso() } }),
		).toHaveLength(1);

		await photos.removePhoto({ data: { id } });
		await expect(photos.getPhoto({ data: { id } })).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
	});
});

describe("storage", () => {
	it("keeps changes after a reload, but not uploaded photos", async () => {
		await weights.updateWeight({
			data: {
				id: readState().weights[0].id,
				date: readState().weights[0].date,
				weightKg: 99,
			},
		});
		await settings.updateSettings({ data: { weightUnit: "LB" } });
		await measurements.saveMeasurement({
			data: { date: todayIso(), type: "WAIST", value: 90 },
		});
		await upload();
		reloadState();

		expect((await weights.listWeights()).at(-1)?.weightKg).toBe(99);
		expect((await settings.getSettings()).weightUnit).toBe("LB");
		expect(await measurements.getMeasurements()).toHaveLength(1);
		expect(await photos.listPhotoPickerOptions()).toHaveLength(6);
	});

	it("starts with sample data when the saved data is broken", () => {
		window.sessionStorage.setItem(STORAGE_KEY, "{broken");
		reloadState();
		expect(readState().userName).toBe("Alex");
	});

	it("resets everything", async () => {
		await goal.endGoal();
		await settings.updateSections({ data: { showBmi: false } });
		resetState();

		expect(await goal.getGoal()).not.toBeNull();
		expect((await settings.getSettings()).showBmi).toBe(true);
		expect(window.sessionStorage.getItem(STORAGE_KEY)).toBeNull();
	});
});

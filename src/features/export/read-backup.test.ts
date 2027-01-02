// @vitest-environment node
import { Readable } from "node:stream";
import { ZipArchive } from "archiver";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readBackup, readBackupPhoto } from "./read-backup";

const json = {
	version: 1,
	exportedAt: "2026-01-02T10:00:00.000Z",
	user: { id: "user-a", email: "a@example.com" },
	settings: {
		weightUnit: "LB",
		heightCm: 172.5,
		locale: "de",
		showMeasurements: true,
		showBmi: false,
		showStreak: true,
		showWeekSummary: true,
		weeklySummary: true,
	},
	goals: [
		{
			id: "goal-1",
			targetWeightKg: 70,
			startWeightKg: null,
			targetDate: null,
			type: "CUT",
			status: "ACTIVE",
			bandKg: null,
			endedAt: null,
			createdAt: "2026-01-01T08:00:00.000Z",
			updatedAt: "2026-01-01T08:00:00.000Z",
		},
	],
	weights: [{ id: "w1", date: "2026-01-01", weightKg: 80.25, note: null }],
	measurements: [{ id: "m1", date: "2026-01-01", type: "WAIST", value: 90 }],
	photos: [
		{
			id: "p1",
			file: "photos/p1.jpg",
			takenOn: "2026-01-01",
			weightEntryId: "w1",
			angle: "FRONT",
			note: null,
			contentType: "image/jpeg",
			sizeBytes: 100_000,
			createdAt: "2026-01-01T08:00:00.000Z",
		},
	],
};

const zip = (files: Record<string, string | Uint8Array>) =>
	new Blob([
		zipSync(
			Object.fromEntries(
				Object.entries(files).map(([name, content]) => [
					name,
					typeof content === "string" ? strToU8(content) : content,
				]),
			),
		) as Uint8Array<ArrayBuffer>,
	]);

describe("readBackup", () => {
	it("reads the restorable part and drops account data", async () => {
		const backup = await readBackup(
			zip({
				"weights.csv": "date,weight (kg)",
				"weight-tracker.json": JSON.stringify(json),
				"photos/2026-01-01-p1.jpg": new Uint8Array(200_000).fill(7),
			}),
		);
		expect(backup).toMatchObject({
			settings: { weightUnit: "LB", heightCm: 172.5, showBmi: false },
			goals: [{ targetWeightKg: 70, status: "ACTIVE" }],
			weights: [{ date: "2026-01-01", weightKg: 80.25, note: null }],
			measurements: [{ type: "WAIST", value: 90 }],
		});
		expect(JSON.stringify(backup)).not.toMatch(/example\.com|user-a|weekly/);
	});

	it("reads a streamed archive like the export and notices damage", async () => {
		const archive = new ZipArchive({ zlib: { level: 6 } });
		const collected = (async () => {
			const chunks: Uint8Array[] = [];
			for await (const chunk of archive) chunks.push(chunk);
			return new Uint8Array(Buffer.concat(chunks));
		})();
		archive.append(JSON.stringify(json), { name: "weight-tracker.json" });
		archive.append(Readable.from([Buffer.alloc(100_000, 7)]), {
			name: "photos/p1.jpg",
		});
		await archive.finalize();
		const bytes = await collected;
		const original = await readBackup(new Blob([bytes]));
		expect(original?.weights).toHaveLength(1);

		const entry = original?.photos?.[0];
		if (!entry) throw new Error("Photo missing");
		const photo = await readBackupPhoto(new Blob([bytes]), entry);
		expect(photo).toMatchObject({ type: "image/jpeg", size: 100_000 });
		expect(
			await readBackupPhoto(new Blob([bytes]), { ...entry, file: "nope" }),
		).toBeNull();

		// One flipped bit must never turn into other values.
		for (let offset = 0; offset < 700; offset += 1) {
			const damaged = bytes.slice();
			damaged[offset] ^= 1;
			const result = await readBackup(new Blob([damaged]));
			if (result) expect(result).toEqual(original);
		}
	});

	it.each([
		["a file that is no archive", new Blob(["date,weight\n2026-01-01,80"])],
		["an archive without the data file", zip({ "other.json": "{}" })],
		["broken JSON", zip({ "weight-tracker.json": "{" })],
		[
			"an unknown version",
			zip({ "weight-tracker.json": JSON.stringify({ ...json, version: 2 }) }),
		],
		[
			"impossible values",
			zip({
				"weight-tracker.json": JSON.stringify({
					...json,
					weights: [{ date: "2026-01-01", weightKg: 9000, note: null }],
				}),
			}),
		],
	])("rejects %s", async (_, file) => {
		expect(await readBackup(file)).toBeNull();
	});

	it("rejects a download that broke off", async () => {
		const full = zip({ "weight-tracker.json": JSON.stringify(json) });
		expect(await readBackup(full.slice(0, 200))).toBeNull();
	});
});

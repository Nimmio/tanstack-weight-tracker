import type { PhotoAngle } from "#/features/photos/schemas";
import { roundWeightKg } from "#/features/weights/schemas";
import { addDaysIso, parseIsoDate, todayIso } from "#/lib/dates";
import { userPhotoPrefix } from "#/lib/s3-keys";
import { type SampleNote, sampleNote } from "./sample-notes";
import type { DemoPhoto, DemoState } from "./store";

/** ID of the only account in the demo. */
export const DEMO_USER_ID = "demo";

/** Days of history before today, about 14 months. */
const HISTORY_DAYS = 425;
/** Days without entries, as days before today (first and last). */
const HOLIDAY = { first: 171, last: 161 };
/** Every one of the latest days has an entry, so the streak is visible. */
const COMPLETE_DAYS = 12;

const FIRST_GOAL = { start: HISTORY_DAYS, end: 238, from: 93.6, to: 86.5 };
const CURRENT_GOAL = { start: 150, due: 68, from: 88.2, to: 80 };

/** Weight without daily noise: days before today and kilograms. */
const TREND: ReadonlyArray<readonly [daysAgo: number, kg: number]> = [
	[425, 93.6],
	[330, 89.6],
	[238, 86.3],
	[200, 86.7],
	[150, 88.2],
	[75, 84.7],
	[30, 82.9],
	[0, 81.8],
];

const NOTES: Record<number, SampleNote> = {
	425: "start",
	238: "goal",
	160: "holiday",
	150: "restart",
	64: "birthday",
	4: "running",
};

const PHOTOS: Array<{ daysAgo: number; angle: PhotoAngle; wall: string }> = [
	{ daysAgo: 423, angle: "FRONT", wall: "#e4e0d8" },
	{ daysAgo: 423, angle: "SIDE", wall: "#e4e0d8" },
	{ daysAgo: 238, angle: "FRONT", wall: "#dbe3e4" },
	{ daysAgo: 149, angle: "BACK", wall: "#e6ddd6" },
	{ daysAgo: 70, angle: "SIDE", wall: "#dde2da" },
	{ daysAgo: 6, angle: "FRONT", wall: "#dfe4e8" },
];

/**
 * Creates a repeatable random generator (mulberry32).
 *
 * @param seed - Start value.
 * @returns A function that returns numbers from 0 to 1.
 */
function createRandom(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let value = Math.imul(state ^ (state >>> 15), 1 | state);
		value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
		return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * Reads the trend line between its fixed points.
 *
 * @param daysAgo - Days before today.
 * @returns The weight in kilograms.
 */
function trendKg(daysAgo: number): number {
	for (let index = 1; index < TREND.length; index += 1) {
		const [fromDay, fromKg] = TREND[index - 1];
		const [toDay, toKg] = TREND[index];
		if (daysAgo >= toDay) {
			const progress = (fromDay - daysAgo) / (fromDay - toDay);
			return fromKg + (toKg - fromKg) * progress;
		}
	}
	return TREND[TREND.length - 1][1];
}

/**
 * Builds a timestamp on the morning of a local day. Today's entries must not lie
 * in the future, so the current time is the upper limit.
 *
 * @param date - A `YYYY-MM-DD` date.
 * @returns An ISO timestamp.
 */
function morning(date: string): string {
	const time = parseIsoDate(date);
	time.setHours(7, 15);
	return new Date(Math.min(time.getTime(), Date.now())).toISOString();
}

/**
 * Creates the weight entries: nearly daily, with natural variation and one
 * holiday without entries.
 *
 * @param today - The last day.
 * @returns Entries from old to new.
 */
function sampleWeights(today: string): DemoState["weights"] {
	const random = createRandom(20_270_102);
	const fixedDays = new Set([
		...Object.keys(NOTES).map(Number),
		...PHOTOS.map((photo) => photo.daysAgo),
	]);
	const weights: DemoState["weights"] = [];
	let drift = 0;
	for (let daysAgo = HISTORY_DAYS; daysAgo >= 0; daysAgo -= 1) {
		drift = drift * 0.6 + (random() - 0.5) * 0.7;
		const skipped = random() < 0.08;
		if (daysAgo <= HOLIDAY.first && daysAgo >= HOLIDAY.last) continue;
		if (skipped && daysAgo >= COMPLETE_DAYS && !fixedDays.has(daysAgo)) {
			continue;
		}
		const date = addDaysIso(today, -daysAgo);
		const savedAt = morning(date);
		const note = NOTES[daysAgo];
		weights.push({
			id: `weight-${date}`,
			date,
			weightKg: roundWeightKg(Math.round((trendKg(daysAgo) + drift) * 10) / 10),
			note: note ? sampleNote(note) : null,
			createdAt: savedAt,
			updatedAt: savedAt,
		});
	}
	return weights;
}

/**
 * Creates the rows of the drawn sample photos.
 *
 * @param today - The last day.
 * @returns Photo rows linked to the entry of their day.
 */
function samplePhotos(today: string): DemoPhoto[] {
	const [, heaviest] = TREND[0];
	return PHOTOS.map(({ daysAgo, angle, wall }, index) => {
		const date = addDaysIso(today, -daysAgo);
		return {
			id: `photo-${index + 1}`,
			s3Key: `${userPhotoPrefix(DEMO_USER_ID)}sample-${index + 1}.svg`,
			takenOn: date,
			weightEntryId: `weight-${date}`,
			angle,
			note: null,
			contentType: "image/svg+xml",
			sizeBytes: 3000,
			createdAt: morning(date),
			sample: {
				angle,
				wall,
				build:
					(trendKg(daysAgo) - CURRENT_GOAL.to) / (heaviest - CURRENT_GOAL.to),
			},
		};
	});
}

/**
 * Creates the complete sample data of the demo. The same day always produces
 * the same data.
 *
 * @param today - Last day with data, by default the current local day.
 * @returns A fresh state.
 */
export function createSampleState(today = todayIso()): DemoState {
	const ago = (days: number) => morning(addDaysIso(today, -days));
	return {
		userName: "Alex",
		settings: {
			id: "settings",
			userId: DEMO_USER_ID,
			weightUnit: "KG",
			heightCm: 184,
			locale: "en",
			timezone: null,
			weeklySummary: false,
			lastSummarySentOn: null,
			showMeasurements: false,
			showBmi: true,
			showStreak: true,
			showWeekSummary: true,
		},
		goals: [
			{
				id: "goal-2",
				targetWeightKg: CURRENT_GOAL.to,
				startWeightKg: CURRENT_GOAL.from,
				targetDate: addDaysIso(today, CURRENT_GOAL.due),
				type: "CUT",
				status: "ACTIVE",
				bandKg: null,
				endedAt: null,
				createdAt: ago(CURRENT_GOAL.start),
				updatedAt: ago(CURRENT_GOAL.start),
			},
			{
				id: "goal-1",
				targetWeightKg: FIRST_GOAL.to,
				startWeightKg: FIRST_GOAL.from,
				targetDate: addDaysIso(today, -FIRST_GOAL.end + 9),
				type: "CUT",
				status: "DONE",
				bandKg: null,
				endedAt: ago(FIRST_GOAL.end),
				createdAt: ago(FIRST_GOAL.start),
				updatedAt: ago(FIRST_GOAL.end),
			},
		],
		weights: sampleWeights(today),
		photos: samplePhotos(today),
		measurements: [],
	};
}

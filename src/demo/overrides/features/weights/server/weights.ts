import { z } from "zod";
import { nextNote, noteText } from "#/demo/sample-notes";
import { demoFn, demoFnWithInput } from "#/demo/server-fn";
import { readState, updateState } from "#/demo/store";
import {
	decodeWeightCursor,
	encodeWeightCursor,
} from "#/features/weights/pagination";
import {
	createWeightSchema,
	importWeightsSchema,
	listWeightsPageSchema,
	listWeightsRangeSchema,
	updateWeightSchema,
} from "#/features/weights/schemas";
import type * as real from "#/features/weights/server/weights";
import type {
	WeightEntryDto,
	WeightPageItem,
	WeightStatPoint,
} from "#/features/weights/server/weights.repo";
import { AppError } from "#/lib/errors";
import { idSchema } from "#/lib/validation";

/**
 * Lists the entries with readable notes, oldest first. Days are unique.
 *
 * @returns Copies of the stored entries.
 */
function ascending(): WeightEntryDto[] {
	return readState()
		.weights.map((entry) => ({ ...entry, note: noteText(entry.note) }))
		.sort((a, b) => (a.date < b.date ? -1 : 1));
}

/**
 * Builds a new entry.
 *
 * @param input - Validated entry data.
 * @returns The entry to store.
 */
function newEntry(input: z.output<typeof createWeightSchema>): WeightEntryDto {
	const now = new Date().toISOString();
	return {
		id: crypto.randomUUID(),
		date: input.date,
		weightKg: input.weightKg,
		note: input.note ?? null,
		createdAt: now,
		updatedAt: now,
	};
}

function duplicateDayError(): AppError {
	return new AppError("An entry for this date already exists", "CONFLICT");
}

/** Lists all entries, newest first. */
export const listWeights = demoFn<typeof real.listWeights>(() =>
	ascending().reverse(),
);

/** Creates an entry; a day can only have one. */
export const createWeight = demoFnWithInput<typeof real.createWeight>()(
	createWeightSchema,
	(data) =>
		updateState((draft) => {
			if (draft.weights.some((entry) => entry.date === data.date)) {
				throw duplicateDayError();
			}
			const entry = newEntry(data);
			draft.weights.push(entry);
			return { ...entry };
		}),
);

/** Changes an entry. */
export const updateWeight = demoFnWithInput<typeof real.updateWeight>()(
	updateWeightSchema,
	(data) =>
		updateState((draft) => {
			const entry = draft.weights.find(({ id }) => id === data.id);
			if (!entry) throw new AppError("Not found", "NOT_FOUND");
			if (
				draft.weights.some(
					({ id, date }) => id !== data.id && date === data.date,
				)
			) {
				throw duplicateDayError();
			}
			entry.date = data.date;
			entry.weightKg = data.weightKg;
			entry.note = nextNote(entry.note, data.note);
			entry.updatedAt = new Date().toISOString();
			return { ...entry, note: noteText(entry.note) };
		}),
);

/** Deletes an entry. Its photos stay, without the link. */
export const removeWeight = demoFnWithInput<typeof real.removeWeight>()(
	z.object({ id: idSchema }),
	(data) =>
		updateState((draft) => {
			const before = draft.weights.length;
			draft.weights = draft.weights.filter(({ id }) => id !== data.id);
			for (const photo of draft.photos) {
				if (photo.weightEntryId === data.id) photo.weightEntryId = null;
			}
			return { removed: draft.weights.length < before };
		}),
);

/** Imports CSV rows and skips or replaces days that already have an entry. */
export const importWeights = demoFnWithInput<typeof real.importWeights>()(
	importWeightsSchema,
	({ entries, mode }) =>
		updateState((draft) => {
			const byDate = new Map(draft.weights.map((entry) => [entry.date, entry]));
			const result = { created: 0, skipped: 0, updated: 0 };
			for (const row of entries) {
				const entry = byDate.get(row.date);
				if (!entry) {
					draft.weights.push(newEntry(row));
					result.created += 1;
				} else if (mode === "update") {
					entry.weightKg = row.weightKg;
					entry.note = nextNote(entry.note, row.note);
					entry.updatedAt = new Date().toISOString();
					result.updated += 1;
				} else {
					result.skipped += 1;
				}
			}
			return result;
		}),
);

/** Lists one page of entries with the weight of the entry before each. */
export const listWeightsPage = demoFnWithInput<typeof real.listWeightsPage>()(
	listWeightsPageSchema,
	({ cursor, limit, month, order }) => {
		const position = cursor ? decodeWeightCursor(cursor) : null;
		if (cursor && !position) {
			throw new AppError("Invalid cursor", "BAD_REQUEST");
		}
		const rows: WeightPageItem[] = ascending()
			.map((entry, index, all) => ({
				...entry,
				previousWeightKg: all[index - 1]?.weightKg ?? null,
			}))
			.filter((entry) => !month || entry.date.startsWith(month));
		if (order === "desc") rows.reverse();
		const remaining = position
			? rows.filter(({ date }) =>
					order === "asc" ? date > position.date : date < position.date,
				)
			: rows;
		const items = remaining.slice(0, limit);
		const last = items.at(-1);
		return {
			items,
			nextCursor:
				last && remaining.length > limit
					? encodeWeightCursor({ date: last.date, id: last.id })
					: null,
		};
	},
);

/** Lists the months with entries, newest first. */
export const listWeightMonths = demoFn<typeof real.listWeightMonths>(() => [
	...new Set(
		ascending()
			.reverse()
			.map(({ date }) => date.slice(0, 7)),
	),
]);

/** Lists the entries of a date range and the one before it. */
export const listWeightsRange = demoFnWithInput<typeof real.listWeightsRange>()(
	listWeightsRangeSchema,
	({ from, to }) => {
		const all = ascending();
		return {
			entries: all.filter(
				({ date }) => (!from || date >= from) && (!to || date <= to),
			),
			anchorBefore: from
				? (all.filter(({ date }) => date < from).at(-1) ?? null)
				: null,
		};
	},
);

/** Summarizes the whole history. */
export const getWeightStats = demoFn<typeof real.getWeightStats>(() => {
	const all = ascending();
	const point = (entry: WeightEntryDto | undefined): WeightStatPoint | null =>
		entry ? { date: entry.date, weightKg: entry.weightKg } : null;
	// A stable sort keeps the earliest day first when weights are equal.
	const byWeight = [...all].sort((a, b) => a.weightKg - b.weightKg);
	const maxKg = byWeight.at(-1)?.weightKg;
	return {
		count: all.length,
		first: point(all[0]),
		latest: point(all.at(-1)),
		min: point(byWeight[0]),
		max: point(all.find(({ weightKg }) => weightKg === maxKg)),
		dates: all.map(({ date }) => date),
	};
});

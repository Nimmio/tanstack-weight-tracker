import { AppError } from "#/lib/errors";
import {
	decodeWeightCursor,
	encodeWeightCursor,
	type WeightCursor,
} from "../pagination";
import type {
	CreateWeightInput,
	ImportWeightsInput,
	ListWeightsPageInput,
	ListWeightsRangeInput,
	UpdateWeightInput,
} from "../schemas";
import {
	bulkUpsertWeightEntries,
	createWeightEntry,
	getWeightStats,
	listWeightEntries,
	listWeightEntriesInRange,
	listWeightEntriesPage,
	listWeightMonths,
	removeWeightEntry,
	updateWeightEntry,
	type WeightEntryPage,
	type WeightPageItem,
	type WeightRangeResult,
	type WeightStats,
} from "./weights.repo";

/** Maximum number of weight entries per user. */
export const MAX_WEIGHT_ENTRIES_PER_USER = 20_000;

/**
 * Lists the authenticated user's entries. Kept separate from the server
 * function wrapper so it can be tested directly.
 *
 * @param userId - The authenticated user's ID.
 * @returns The user's entries.
 */
export function listWeightsForUser(userId: string) {
	return listWeightEntries(userId);
}

/**
 * Creates an entry for the authenticated user.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated entry data.
 * @returns The created entry.
 */
export async function createWeightForUser(
	userId: string,
	input: CreateWeightInput,
) {
	return createWeightEntry(userId, input, {
		maxEntries: MAX_WEIGHT_ENTRIES_PER_USER,
	});
}

/**
 * Updates an entry owned by the authenticated user.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated entry data with an ID.
 * @returns The updated entry.
 */
export function updateWeightForUser(userId: string, input: UpdateWeightInput) {
	return updateWeightEntry(userId, input);
}

/**
 * Deletes an entry owned by the authenticated user.
 *
 * @param userId - The authenticated user's ID.
 * @param id - The entry ID.
 * @returns True when a row was deleted.
 */
export function removeWeightForUser(userId: string, id: string) {
	return removeWeightEntry(userId, id);
}

/**
 * Imports validated weight rows for a user and enforces the per-user entry
 * limit. Dates that already have an entry are skipped unless `input.mode` is
 * `update`.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated import batch.
 * @returns Counts of created, skipped, and updated rows.
 */
export async function importWeightsForUser(
	userId: string,
	input: ImportWeightsInput,
) {
	return bulkUpsertWeightEntries(userId, input.entries, input.mode, {
		maxEntries: MAX_WEIGHT_ENTRIES_PER_USER,
	});
}

/** One page of weight entries plus the opaque cursor for the next page. */
export type WeightPageResponse = {
	items: WeightPageItem[];
	nextCursor: string | null;
};

/**
 * Builds the error for a malformed pagination cursor.
 *
 * @returns An AppError with code `BAD_REQUEST`.
 */
function invalidCursorError(): AppError {
	return new AppError("Invalid cursor", "BAD_REQUEST");
}

/**
 * Lists one cursor-paginated page of the authenticated user's weight entries.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated page query.
 * @returns The page items and an opaque next cursor, if any.
 * @throws AppError with code BAD_REQUEST for a malformed cursor token.
 */
export async function listWeightsPageForUser(
	userId: string,
	input: ListWeightsPageInput,
): Promise<WeightPageResponse> {
	let cursor: WeightCursor | undefined;
	if (input.cursor !== undefined) {
		const decoded = decodeWeightCursor(input.cursor);
		if (!decoded) throw invalidCursorError();
		cursor = decoded;
	}

	const page: WeightEntryPage = await listWeightEntriesPage(userId, {
		cursor,
		limit: input.limit,
		month: input.month,
		order: input.order,
	});

	return {
		items: page.items,
		nextCursor: page.nextCursor ? encodeWeightCursor(page.nextCursor) : null,
	};
}

/**
 * Lists the authenticated user's months with at least one entry, newest first.
 *
 * @param userId - The authenticated user's ID.
 * @returns Distinct `YYYY-MM` strings.
 */
export function listWeightMonthsForUser(userId: string): Promise<string[]> {
	return listWeightMonths(userId);
}

/**
 * Lists the authenticated user's entries in an optional inclusive date range.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Optional validated `from`/`to` dates.
 * @returns Ascending entries plus the entry immediately before `from`.
 */
export function listWeightsRangeForUser(
	userId: string,
	input: ListWeightsRangeInput,
): Promise<WeightRangeResult> {
	return listWeightEntriesInRange(userId, input);
}

/**
 * Computes complete-history weight statistics for the authenticated user.
 *
 * @param userId - The authenticated user's ID.
 * @returns Count, boundary/extreme points, and sorted dates.
 */
export function getWeightStatsForUser(userId: string): Promise<WeightStats> {
	return getWeightStats(userId);
}

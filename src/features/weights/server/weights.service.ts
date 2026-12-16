import { AppError } from "#/lib/errors";
import type {
	CreateWeightInput,
	ImportWeightsInput,
	UpdateWeightInput,
} from "../schemas";
import {
	bulkUpsertWeightEntries,
	countWeightEntries,
	createWeightEntry,
	listWeightEntries,
	removeWeightEntry,
	updateWeightEntry,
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
	const count = await countWeightEntries(userId);
	if (count >= MAX_WEIGHT_ENTRIES_PER_USER) {
		throw new AppError("Entry limit reached", "CONFLICT");
	}
	return createWeightEntry(userId, input);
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
 * Imports validated weight rows for a user, skipping dates that already have an
 * entry and enforcing the per-user entry limit.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated import batch.
 * @returns Counts of created and skipped rows.
 */
export async function importWeightsForUser(
	userId: string,
	input: ImportWeightsInput,
) {
	const count = await countWeightEntries(userId);
	if (count + input.entries.length > MAX_WEIGHT_ENTRIES_PER_USER) {
		throw new AppError("Entry limit reached", "CONFLICT");
	}
	return bulkUpsertWeightEntries(userId, input.entries, "skip");
}

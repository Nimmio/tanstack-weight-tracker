import type { CreateWeightInput, UpdateWeightInput } from "../schemas";
import {
	createWeightEntry,
	listWeightEntries,
	removeWeightEntry,
	updateWeightEntry,
} from "./weights.repo";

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
export function createWeightForUser(userId: string, input: CreateWeightInput) {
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

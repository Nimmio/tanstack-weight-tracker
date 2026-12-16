import type { SaveMeasurementInput } from "../schemas";
import {
	listMeasurementsForUser,
	removeMeasurement,
	upsertMeasurement,
} from "./measurements.repo";

/**
 * Lists the authenticated user's measurements.
 *
 * @param userId - The authenticated user's ID.
 * @returns The user's measurements.
 */
export function listMeasurements(userId: string) {
	return listMeasurementsForUser(userId);
}

/**
 * Saves a measurement for the authenticated user.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated measurement input.
 * @returns The saved measurement.
 */
export function saveMeasurementForUser(
	userId: string,
	input: SaveMeasurementInput,
) {
	return upsertMeasurement(userId, input);
}

/**
 * Removes one of the authenticated user's measurements.
 *
 * @param userId - The authenticated user's ID.
 * @param id - Measurement row ID.
 * @returns True when a row was removed.
 */
export function removeMeasurementForUser(userId: string, id: string) {
	return removeMeasurement(userId, id);
}

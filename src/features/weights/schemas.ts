import { z } from "zod";
import { isFutureIsoDate, isValidIsoDate } from "#/lib/dates";

/** Minimum accepted weight in kilograms. */
export const MIN_WEIGHT_KG = 20;
/** Maximum accepted weight in kilograms. */
export const MAX_WEIGHT_KG = 500;
/** Maximum number of rows accepted in one CSV import. */
export const MAX_IMPORT_ROWS = 5000;
/** Maximum CSV text size accepted by the import server function (about 1 MB). */
export const MAX_IMPORT_TEXT_LENGTH = 1_000_000;

/** A plain calendar date that is not in the future. */
export const entryDateSchema = z
	.string()
	.refine(isValidIsoDate, "Enter a valid date")
	.refine((value) => !isFutureIsoDate(value), "Date cannot be in the future");

/** Fields shared by create and update; weight is always kilograms. */
const weightFields = {
	date: entryDateSchema,
	weightKg: z
		.number({ error: "Enter a weight" })
		.min(MIN_WEIGHT_KG, `Weight must be at least ${MIN_WEIGHT_KG} kg`)
		.max(MAX_WEIGHT_KG, `Weight must be at most ${MAX_WEIGHT_KG} kg`),
	note: z.string().trim().max(500).optional(),
};

/** Server input for creating a weight entry. */
export const createWeightSchema = z.object(weightFields);

/** Server input for updating a weight entry. */
export const updateWeightSchema = z.object({
	id: z.string().min(1),
	...weightFields,
});

export type CreateWeightInput = z.infer<typeof createWeightSchema>;
export type UpdateWeightInput = z.infer<typeof updateWeightSchema>;

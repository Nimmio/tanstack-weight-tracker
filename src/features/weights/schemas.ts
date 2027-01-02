import { z } from "zod";
import { isFutureIsoDate, isValidIsoDate } from "#/lib/dates";
import { idSchema, validationError } from "#/lib/validation";

/** Minimum accepted weight in kilograms. */
export const MIN_WEIGHT_KG = 20;
/** Maximum accepted weight in kilograms. */
export const MAX_WEIGHT_KG = 500;
/** Maximum number of rows accepted in one CSV import. */
export const MAX_IMPORT_ROWS = 5000;
/** Maximum CSV text size accepted by the import server function (about 1 MB). */
export const MAX_IMPORT_TEXT_LENGTH = 1_000_000;
/** Number of decimal places stored in the database for weights in kilograms. */
export const WEIGHT_KG_DECIMALS = 2;

/**
 * Rounds a weight in kilograms to database precision (`Decimal(5,2)`).
 *
 * Input in pounds converts to repeating decimals; rounding here keeps the
 * validated value, CSV round-trips, and stored value identical.
 *
 * @param kg - Weight in kilograms.
 * @returns The weight rounded to two decimal places.
 */
export function roundWeightKg(kg: number): number {
	const factor = 10 ** WEIGHT_KG_DECIMALS;
	return Math.round((kg + Number.EPSILON) * factor) / factor;
}

/** A plain calendar date that is not in the future. */
export const entryDateSchema = z
	.string()
	.refine(isValidIsoDate, validationError("date_invalid"))
	.refine((value) => !isFutureIsoDate(value), validationError("date_future"));

/** Fields shared by create and update; weight is always kilograms. */
const weightFields = {
	date: entryDateSchema,
	weightKg: z
		.number({ error: validationError("weight_enter") })
		.min(MIN_WEIGHT_KG, validationError("weight_min", { min: MIN_WEIGHT_KG }))
		.max(MAX_WEIGHT_KG, validationError("weight_max", { max: MAX_WEIGHT_KG }))
		.transform(roundWeightKg),
	note: z.string().trim().max(500).optional(),
};

/** Server input for creating a weight entry. */
export const createWeightSchema = z.object(weightFields);

/** Server input for updating a weight entry. */
export const updateWeightSchema = z.object({
	id: idSchema,
	...weightFields,
	/** `undefined` keeps the stored note, `null` clears it. */
	note: z.string().trim().max(500).nullish(),
});

/** How an import treats days that already have an entry. */
export const importModeSchema = z.enum(["skip", "update"]);

/** Server input for importing validated CSV rows. */
export const importWeightsSchema = z.object({
	/** Omitted means `skip`, so nothing is overwritten by accident. */
	mode: importModeSchema.optional(),
	entries: z
		.array(createWeightSchema)
		.min(1, validationError("import_error_no_valid_rows"))
		.max(MAX_IMPORT_ROWS, validationError("import_error_too_many_rows"))
		.refine(
			(entries) =>
				new Set(entries.map((entry) => entry.date)).size === entries.length,
			validationError("import_error_duplicate_date"),
		),
});

/** Default page size for paginated weight listings. */
export const WEIGHTS_PAGE_DEFAULT_LIMIT = 50;
/** Upper bound for one page of weight entries. */
export const WEIGHTS_PAGE_MAX_LIMIT = 100;

const monthSchema = z
	.string()
	.regex(/^\d{4}-(0[1-9]|1[0-2])$/, validationError("date_invalid"));

/** Server input for cursor-based pagination of weight entries. */
export const listWeightsPageSchema = z.object({
	cursor: z.string().min(1).max(512).optional(),
	limit: z
		.number()
		.int()
		.min(1)
		.max(WEIGHTS_PAGE_MAX_LIMIT)
		.default(WEIGHTS_PAGE_DEFAULT_LIMIT),
	month: monthSchema.optional(),
	order: z.enum(["asc", "desc"]).default("desc"),
});

/** Server input for listing weight entries within an optional date range. */
export const listWeightsRangeSchema = z.object({
	from: z
		.string()
		.refine(isValidIsoDate, validationError("date_invalid"))
		.optional(),
	to: z
		.string()
		.refine(isValidIsoDate, validationError("date_invalid"))
		.optional(),
});

export type CreateWeightInput = z.infer<typeof createWeightSchema>;
export type UpdateWeightInput = z.infer<typeof updateWeightSchema>;
export type ImportMode = z.infer<typeof importModeSchema>;
export type ImportWeightsInput = z.infer<typeof importWeightsSchema>;
export type ListWeightsPageInput = z.infer<typeof listWeightsPageSchema>;
export type ListWeightsRangeInput = z.infer<typeof listWeightsRangeSchema>;

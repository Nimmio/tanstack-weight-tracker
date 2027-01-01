import { z } from "zod";
import { MAX_WEIGHT_KG, MIN_WEIGHT_KG } from "#/features/weights/schemas";
import { isValidIsoDate } from "#/lib/dates";
import { validationError } from "#/lib/validation";

/** A valid calendar date; goal dates may be in the future. */
export const goalDateSchema = z
	.string()
	.refine(isValidIsoDate, validationError("date_invalid"));

const weightSchema = z
	.number({ error: validationError("weight_enter") })
	.min(MIN_WEIGHT_KG, validationError("weight_min", { min: MIN_WEIGHT_KG }))
	.max(MAX_WEIGHT_KG, validationError("weight_max", { max: MAX_WEIGHT_KG }));

/** Goal phase type. */
export const goalTypeSchema = z.enum(["CUT", "BULK", "MAINTAIN"]);
export type GoalType = z.infer<typeof goalTypeSchema>;

/** Server input for creating or replacing the user's goal. */
export const upsertGoalSchema = z.object({
	targetWeightKg: weightSchema,
	startWeightKg: weightSchema.nullish(),
	targetDate: goalDateSchema.nullish(),
	type: goalTypeSchema.optional(),
	bandKg: z
		.number()
		.min(0.1, validationError("band_min", { min: 0.1 }))
		.max(20, validationError("band_max", { max: 20 }))
		.nullish(),
});

export type UpsertGoalInput = z.infer<typeof upsertGoalSchema>;

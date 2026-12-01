import { z } from "zod";
import { MAX_WEIGHT_KG, MIN_WEIGHT_KG } from "#/features/weights/schemas";
import { isValidIsoDate } from "#/lib/dates";

/** A valid calendar date; goal dates may be in the future. */
export const goalDateSchema = z
	.string()
	.refine(isValidIsoDate, "Enter a valid date");

const weightSchema = z
	.number({ error: "Enter a weight" })
	.min(MIN_WEIGHT_KG, `Weight must be at least ${MIN_WEIGHT_KG} kg`)
	.max(MAX_WEIGHT_KG, `Weight must be at most ${MAX_WEIGHT_KG} kg`);

/** Server input for creating or replacing the user's goal. */
export const upsertGoalSchema = z.object({
	targetWeightKg: weightSchema,
	startWeightKg: weightSchema.nullish(),
	targetDate: goalDateSchema.nullish(),
});

export type UpsertGoalInput = z.infer<typeof upsertGoalSchema>;

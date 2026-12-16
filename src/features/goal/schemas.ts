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
		.min(0.1, "Band must be at least 0.1 kg")
		.max(20, "Band must be at most 20 kg")
		.nullish(),
});

export type UpsertGoalInput = z.infer<typeof upsertGoalSchema>;

import { z } from "zod";

/** The units a user can choose for display and input. Storage is always kg. */
export const weightUnitSchema = z.enum(["KG", "LB"]);

export type WeightUnit = z.infer<typeof weightUnitSchema>;

/** Validation for updating user settings. */
export const updateSettingsSchema = z.object({
	weightUnit: weightUnitSchema,
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

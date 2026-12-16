import { z } from "zod";
import { MAX_NAME_LENGTH } from "#/features/auth/schemas";

/** Validate a trimmed account display name. */
export const nameSchema = z
	.string()
	.trim()
	.min(1, "Name is required")
	.max(MAX_NAME_LENGTH, "Name is too long");

/** The units a user can choose for display and input. Storage is always kg. */
export const weightUnitSchema = z.enum(["KG", "LB"]);

export type WeightUnit = z.infer<typeof weightUnitSchema>;

/** Validation for updating user settings. */
export const updateSettingsSchema = z.object({
	weightUnit: weightUnitSchema,
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

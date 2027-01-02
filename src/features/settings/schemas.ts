import { z } from "zod";
import { MAX_NAME_LENGTH } from "#/features/auth/schemas";
import { isValidTimeZone } from "#/features/reminders/schemas";
import { locales } from "#/paraglide/runtime";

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

/** Optional adult height in centimeters; null clears the saved height. */
export const heightCmSchema = z
	.number()
	.min(100, "Height must be at least 100 cm")
	.max(250, "Height must be at most 250 cm");

/** Validation for updating the optional height. */
export const updateHeightSchema = z.object({
	heightCm: heightCmSchema.nullable(),
});

/** IANA timezone name accepted by Intl, stored for weekly summary scheduling. */
export const timezoneSchema = z
	.string()
	.trim()
	.min(1, "Enter a timezone")
	.max(100)
	.refine(isValidTimeZone, "Enter a valid timezone");

/** Validation for opting into or out of weekly summary emails. */
export const updateWeeklySummarySchema = z.object({
	weeklySummary: z.boolean(),
	// Optional so older clients keep working; the UI sends the browser timezone.
	timezone: timezoneSchema.optional(),
});

/** Optional parts of the app a user can show or hide. */
export const SECTION_KEYS = [
	"showMeasurements",
	"showBmi",
	"showStreak",
	"showWeekSummary",
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

/** Validation for showing or hiding optional sections; omitted ones stay. */
export const updateSectionsSchema = z
	.object({
		showMeasurements: z.boolean(),
		showBmi: z.boolean(),
		showStreak: z.boolean(),
		showWeekSummary: z.boolean(),
	} satisfies Record<SectionKey, z.ZodBoolean>)
	.partial();

/** Supported UI and email locales, derived from the Paraglide project. */
export const localeSchema = z.enum(locales);

export type AppLocale = z.infer<typeof localeSchema>;

/**
 * Coerces a stored or untrusted locale string to a supported locale.
 *
 * @param value - Locale value read from settings or a request.
 * @returns A supported locale, falling back to English.
 */
export function normalizeLocale(value: string | null | undefined): AppLocale {
	return value === "de" ? "de" : "en";
}

/** Validation for persisting the user's language preference. */
export const updateLocaleSchema = z.object({
	locale: localeSchema,
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
export type UpdateLocaleInput = z.infer<typeof updateLocaleSchema>;
export type UpdateSectionsInput = z.infer<typeof updateSectionsSchema>;
export type UpdateHeightInput = z.infer<typeof updateHeightSchema>;
export type UpdateWeeklySummaryInput = z.infer<
	typeof updateWeeklySummarySchema
>;

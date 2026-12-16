import { z } from "zod";

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Supported reminder delivery channels. */
export const reminderChannelSchema = z.enum(["EMAIL"]);

/** Time of day in 24-hour `HH:mm` format. */
export const reminderTimeSchema = z
	.string()
	.regex(TIME_PATTERN, "Enter a time in HH:mm format");

/**
 * Checks whether a string is a valid IANA timezone name.
 *
 * @param value - Candidate timezone name.
 * @returns True when Intl accepts the timezone.
 */
export function isValidTimeZone(value: string): boolean {
	if (!value.trim()) return false;
	try {
		new Intl.DateTimeFormat("en-US", { timeZone: value }).format();
		return true;
	} catch {
		return false;
	}
}

/** IANA timezone name accepted by Intl. */
export const reminderTimezoneSchema = z
	.string()
	.trim()
	.min(1, "Enter a timezone")
	.max(100)
	.refine(isValidTimeZone, "Enter a valid timezone");

/** ISO weekdays (1 = Monday through 7 = Sunday) without duplicates. */
export const reminderWeekdaysSchema = z
	.array(z.number().int().min(1).max(7))
	.min(1, "Choose at least one day")
	.max(7)
	.refine(
		(days) => new Set(days).size === days.length,
		"Weekdays must be unique",
	)
	.transform((days) => [...days].sort((a, b) => a - b));

/** Validation for saving a user's reminder settings. */
export const saveReminderSchema = z.object({
	enabled: z.boolean(),
	timeOfDay: reminderTimeSchema,
	weekdays: reminderWeekdaysSchema,
	timezone: reminderTimezoneSchema,
	channel: reminderChannelSchema.default("EMAIL"),
});

export type SaveReminderInput = z.infer<typeof saveReminderSchema>;
export type SaveReminderFormInput = z.input<typeof saveReminderSchema>;

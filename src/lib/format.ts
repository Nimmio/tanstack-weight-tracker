import type { Locale } from "date-fns";
import { de, enUS } from "date-fns/locale";
import { parseIsoDate } from "#/lib/dates";
import { getLocale } from "#/paraglide/runtime";

/** Named date layouts used across the app. */
export type DateStyle = "short" | "medium" | "long" | "monthYear";

const DATE_OPTIONS: Record<DateStyle, Intl.DateTimeFormatOptions> = {
	short: { day: "numeric", month: "short" },
	medium: { day: "numeric", month: "short", year: "numeric" },
	long: { day: "numeric", month: "long", year: "numeric" },
	monthYear: { month: "long", year: "numeric" },
};

/**
 * Formats a plain `YYYY-MM-DD` date in the current app language.
 *
 * @param iso - A plain calendar date.
 * @param style - Which parts of the date to show.
 * @returns The localized date string.
 */
export function formatDate(iso: string, style: DateStyle = "medium"): string {
	return new Intl.DateTimeFormat(getLocale(), DATE_OPTIONS[style]).format(
		parseIsoDate(iso),
	);
}

/**
 * Formats a number in the current app language.
 *
 * @param value - The number to format.
 * @param digits - Fraction digits to always show.
 * @returns The localized number string.
 */
export function formatNumber(value: number, digits = 1): string {
	return new Intl.NumberFormat(getLocale(), {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
	}).format(value);
}

/**
 * Returns the date-fns locale that matches the active app language, for
 * libraries such as react-day-picker that format dates themselves.
 *
 * @returns The date-fns locale for the current Paraglide locale.
 */
export function getDateLocale(): Locale {
	return getLocale() === "de" ? de : enUS;
}

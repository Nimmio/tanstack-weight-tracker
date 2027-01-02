import { getLocale } from "#/paraglide/runtime";

/**
 * Parses a decimal typed by the user. Accepts a comma or a dot as the decimal
 * separator and never returns NaN or Infinity.
 *
 * @param raw - The raw input value.
 * @returns A finite number, or null when the input is empty or invalid.
 */
export function parseDecimalInput(raw: string): number | null {
	const trimmed = raw.trim();
	if (!/^-?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(trimmed)) return null;
	const numeric = Number(trimmed.replace(",", "."));
	return Number.isFinite(numeric) ? numeric : null;
}

/**
 * Formats a number as an editable input value in the app language, without
 * grouping or forced decimals.
 *
 * @param value - The number to show.
 * @returns For example "80.7", or "80,7" in German.
 */
export function formatDecimalInput(value: number): string {
	const text = String(value);
	return getLocale() === "de" ? text.replace(".", ",") : text;
}

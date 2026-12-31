/**
 * Parses a measurement value typed by the user. Accepts a comma or a dot as
 * the decimal separator, rejects anything else, and never returns NaN or
 * Infinity so callers can safely pass the result to unit conversion.
 *
 * @param raw - The raw input value.
 * @returns A finite number, or null when the input is empty or invalid.
 */
export function parseMeasurementInput(raw: string): number | null {
	const trimmed = raw.trim();
	if (!trimmed) return null;
	if (!/^-?\d+(?:[.,]\d+)?$/.test(trimmed)) return null;
	const numeric = Number(trimmed.replace(",", "."));
	return Number.isFinite(numeric) ? numeric : null;
}

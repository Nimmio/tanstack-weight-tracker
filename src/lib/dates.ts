/**
 * Formats a Date as a plain `YYYY-MM-DD` string using local calendar fields.
 * Plain date strings avoid time zone shifts when they travel to the server.
 *
 * @param date - The date to format.
 * @returns The ISO calendar date.
 */
export function formatIsoDate(date: Date): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

/**
 * Parses a plain `YYYY-MM-DD` string at local noon. Noon avoids DST edge cases
 * that can move midnight onto the previous day.
 *
 * @param iso - A plain calendar date.
 * @returns The corresponding local Date.
 */
export function parseIsoDate(iso: string): Date {
	const [year, month, day] = iso.split("-").map(Number);
	return new Date(year, month - 1, day, 12, 0, 0, 0);
}

/**
 * Returns today's local calendar date.
 *
 * @returns A `YYYY-MM-DD` string.
 */
export function todayIso(): string {
	return formatIsoDate(new Date());
}

/**
 * Checks that a string is a real calendar date in `YYYY-MM-DD` form.
 *
 * @param value - The string to check.
 * @returns True when the string is a valid calendar date.
 */
export function isValidIsoDate(value: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
		return false;
	}

	const [year, month, day] = value.split("-").map(Number);
	const date = new Date(Date.UTC(year, month - 1, day));
	return (
		date.getUTCFullYear() === year &&
		date.getUTCMonth() === month - 1 &&
		date.getUTCDate() === day
	);
}

/**
 * Checks whether a plain date is after today.
 *
 * @param value - The date to check.
 * @param today - Today's date, injectable for tests.
 * @returns True when the date is in the future.
 */
export function isFutureIsoDate(value: string, today = todayIso()): boolean {
	return value > today;
}

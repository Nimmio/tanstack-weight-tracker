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
 * Adds a number of calendar days to a plain date without local timezone math.
 *
 * @param iso - A `YYYY-MM-DD` calendar date.
 * @param days - Days to add; negative values subtract.
 * @returns The resulting `YYYY-MM-DD` date.
 */
export function addDaysIso(iso: string, days: number): string {
	const [year, month, day] = iso.split("-").map(Number);
	const date = new Date(Date.UTC(year, month - 1, day + days));
	return date.toISOString().slice(0, 10);
}

/**
 * Counts whole calendar days from one plain date to another.
 *
 * @param from - Earlier plain date.
 * @param to - Later plain date.
 * @returns The day difference.
 */
export function daysBetweenIso(from: string, to: string): number {
	const fromMs = Date.UTC(...toDateParts(from));
	const toMs = Date.UTC(...toDateParts(to));
	return Math.round((toMs - fromMs) / (24 * 60 * 60 * 1000));
}

/**
 * Splits a `YYYY-MM-DD` string into year, month index, and day for Date.UTC.
 *
 * @param iso - A plain calendar date.
 * @returns Tuple accepted by Date.UTC.
 */
function toDateParts(iso: string): [number, number, number] {
	const [year, month, day] = iso.split("-").map(Number);
	return [year, month - 1, day];
}

/**
 * Returns today's calendar date in UTC. Server-side validation uses this so
 * the result does not depend on the host process timezone.
 *
 * @param now - Current instant, injectable for tests.
 * @returns A `YYYY-MM-DD` string in UTC.
 */
export function utcTodayIso(now = new Date()): string {
	return now.toISOString().slice(0, 10);
}

/**
 * Checks whether a plain date is too far in the future to be a real entry.
 *
 * The server runs in UTC while a user's local calendar day can be ahead of it
 * by up to a day (UTC+14). Allow one day of tolerance beyond UTC today so a
 * user just past local midnight can still log "today".
 *
 * @param value - The date to check.
 * @param today - UTC today, injectable for tests.
 * @returns True when the date is beyond UTC today plus one day.
 */
export function isFutureIsoDate(value: string, today = utcTodayIso()): boolean {
	return value > addDaysIso(today, 1);
}

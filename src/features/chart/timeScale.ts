import { daysBetweenIso } from "#/lib/dates";

const DAY_MS = 24 * 60 * 60 * 1000;
/** From this span on, day and month alone would repeat on the axis. */
const YEAR_LABEL_MIN_DAYS = 365;
/** Longer spans that cross New Year need the year as well. */
const NEW_YEAR_LABEL_MIN_DAYS = 180;

export type TimeDomain = [number, number];

/**
 * Converts a plain date to its position on the chart's time axis. UTC midnight
 * keeps every day equally long, regardless of time zone and DST changes.
 *
 * @param iso - Plain `YYYY-MM-DD` date.
 * @returns UTC timestamp in milliseconds.
 */
export function toAxisTime(iso: string): number {
	return daysBetweenIso("1970-01-01", iso) * DAY_MS;
}

/**
 * Converts a time axis position back to its plain date.
 *
 * @param time - UTC timestamp in milliseconds.
 * @returns The `YYYY-MM-DD` date.
 */
export function fromAxisTime(time: number): string {
	return new Date(time).toISOString().slice(0, 10);
}

/**
 * Builds the X-axis domain from the first to the last charted date. A single
 * date gets a day on each side so its point sits in the middle.
 *
 * @param dates - Ascending plain dates.
 * @returns Lower and upper timestamps, or undefined without dates.
 */
export function getTimeDomain(dates: string[]): TimeDomain | undefined {
	if (dates.length === 0) {
		return undefined;
	}
	const first = toAxisTime(dates[0]);
	const last = toAxisTime(dates[dates.length - 1]);
	return first === last ? [first - DAY_MS, last + DAY_MS] : [first, last];
}

/**
 * Spreads ticks evenly from the first to the last charted date. Every tick is a
 * different whole day, so short ranges get fewer ticks instead of repeats.
 *
 * @param dates - Ascending plain dates.
 * @param maxTicks - Upper limit for the number of ticks, at least two.
 * @returns Ascending tick timestamps.
 */
export function getTimeTicks(dates: string[], maxTicks: number): number[] {
	if (dates.length === 0) {
		return [];
	}
	const first = toAxisTime(dates[0]);
	const days = daysBetweenIso(dates[0], dates[dates.length - 1]);
	if (days === 0) {
		return [first];
	}
	const intervals = Math.min(maxTicks - 1, days);
	return Array.from(
		{ length: intervals + 1 },
		(_, index) => first + Math.round((index * days) / intervals) * DAY_MS,
	);
}

/**
 * Checks whether tick labels need the year to stay unambiguous.
 *
 * @param dates - Ascending plain dates.
 * @returns True for a year or more, or half a year across two calendar years.
 */
export function needsYearLabels(dates: string[]): boolean {
	if (dates.length === 0) return false;
	const first = dates[0];
	const last = dates[dates.length - 1];
	const days = daysBetweenIso(first, last);
	return (
		days >= YEAR_LABEL_MIN_DAYS ||
		(days > NEW_YEAR_LABEL_MIN_DAYS && first.slice(0, 4) !== last.slice(0, 4))
	);
}

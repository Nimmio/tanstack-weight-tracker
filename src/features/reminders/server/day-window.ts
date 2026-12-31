import { localDateInTimeZone } from "../due";

/**
 * Returns the timezone offset (local wall-clock minus UTC) for an instant.
 *
 * @param date - Instant to inspect.
 * @param timeZone - IANA timezone name.
 * @returns Offset in milliseconds (positive east of UTC).
 */
function timeZoneOffsetMs(date: Date, timeZone: string): number {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hourCycle: "h23",
	}).formatToParts(date);
	const part = (type: Intl.DateTimeFormatPartTypes) =>
		Number(parts.find((item) => item.type === type)?.value ?? "0");
	const asUtc = Date.UTC(
		part("year"),
		part("month") - 1,
		part("day"),
		part("hour"),
		part("minute"),
		part("second"),
	);
	return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * Returns the UTC instant at which the user's current local calendar day
 * started. Used to make "at most once per local day" claims atomic with a
 * single `lastSentOn < dayStart` condition.
 *
 * @param date - Any instant within the local day.
 * @param timeZone - IANA timezone name.
 * @returns The UTC instant of local midnight.
 */
export function localDayStartUtc(date: Date, timeZone: string): Date {
	const localDate = localDateInTimeZone(date, timeZone);
	const [year, month, day] = localDate.split("-").map(Number);
	const midnightAsUtc = Date.UTC(year, month - 1, day);
	// Two passes handle daylight-saving changes around midnight.
	const firstGuess =
		midnightAsUtc - timeZoneOffsetMs(new Date(midnightAsUtc), timeZone);
	return new Date(
		midnightAsUtc - timeZoneOffsetMs(new Date(firstGuess), timeZone),
	);
}

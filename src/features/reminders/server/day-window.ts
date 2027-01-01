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

	// A simple two-pass offset guess fails when local midnight does not exist
	// (spring-forward at 00:00, e.g. America/Havana or America/Sao_Paulo
	// historically): the second pass uses the post-transition offset and lands
	// on the previous local day. Instead collect the offsets around the target
	// midnight, turn each into a candidate instant, and pick the earliest
	// candidate whose local calendar date is actually the target date. Taking
	// the minimum also resolves fall-back at midnight, where two candidates can
	// share the target date but only the later one is midnight.
	const candidates = new Set<number>();
	for (const dayOffset of [-2, -1, 0, 1, 2]) {
		const probe = new Date(midnightAsUtc + dayOffset * 86_400_000);
		const offset = timeZoneOffsetMs(probe, timeZone);
		const candidate = midnightAsUtc - offset;
		if (localDateInTimeZone(new Date(candidate), timeZone) === localDate) {
			candidates.add(candidate);
		}
	}
	if (candidates.size > 0) {
		return new Date(Math.min(...candidates));
	}

	// Unreachable for real IANA zones with existing local dates, but keep the
	// previous two-pass result as a safe fallback if Intl returns no candidate.
	const firstGuess =
		midnightAsUtc - timeZoneOffsetMs(new Date(midnightAsUtc), timeZone);
	return new Date(
		midnightAsUtc - timeZoneOffsetMs(new Date(firstGuess), timeZone),
	);
}

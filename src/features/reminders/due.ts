const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Reminder fields needed to decide whether a message is due. */
export type ReminderDueSetting = {
	enabled: boolean;
	timeOfDay: string;
	weekdays: number[];
	timezone: string;
	lastSentOn?: Date | string | null;
};

type LocalClock = {
	date: string;
	weekday: number;
	minutes: number;
};

/**
 * Reads the local calendar date, ISO weekday, and minutes since midnight for an
 * instant in a timezone. Uses Intl so DST transitions are handled correctly.
 *
 * @param date - The instant to inspect.
 * @param timeZone - IANA timezone name.
 * @returns The local clock fields.
 * @throws RangeError when the timezone is invalid.
 */
function getLocalClock(date: Date, timeZone: string): LocalClock {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	}).formatToParts(date);
	const part = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find((item) => item.type === type)?.value ?? "";

	const year = Number(part("year"));
	const month = Number(part("month"));
	const day = Number(part("day"));
	const hour = Number(part("hour"));
	const minute = Number(part("minute"));
	const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();

	return {
		date: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
		weekday: dayOfWeek === 0 ? 7 : dayOfWeek,
		minutes: hour * 60 + minute,
	};
}

/**
 * Returns the local calendar date for an instant in a timezone.
 *
 * @param date - The instant to inspect.
 * @param timeZone - IANA timezone name.
 * @returns A `YYYY-MM-DD` string in that timezone.
 */
export function localDateInTimeZone(date: Date, timeZone: string): string {
	return getLocalClock(date, timeZone).date;
}

/**
 * Decides whether a reminder should be sent for a user at a given instant.
 * Respects the user's timezone, selected ISO weekdays (1 = Monday, 7 = Sunday),
 * configured time, whether a weight is already logged for the local day, and
 * whether a reminder was already sent that local day.
 *
 * @param setting - The user's reminder settings.
 * @param now - Current instant, injectable for tests.
 * @param hasEntryToday - Whether the user already has a weight entry for their local today.
 * @returns True when the reminder is due.
 */
export function isReminderDue(
	setting: ReminderDueSetting,
	now: Date,
	hasEntryToday: boolean,
): boolean {
	if (!setting.enabled || hasEntryToday || setting.weekdays.length === 0) {
		return false;
	}

	const timeMatch = TIME_PATTERN.exec(setting.timeOfDay);
	if (!timeMatch) {
		return false;
	}
	const targetMinutes = Number(timeMatch[1]) * 60 + Number(timeMatch[2]);

	let local: LocalClock;
	try {
		local = getLocalClock(now, setting.timezone);
	} catch {
		return false;
	}

	if (!setting.weekdays.includes(local.weekday)) {
		return false;
	}
	if (local.minutes < targetMinutes) {
		return false;
	}

	if (setting.lastSentOn) {
		const lastSent =
			setting.lastSentOn instanceof Date
				? setting.lastSentOn
				: new Date(setting.lastSentOn);
		if (Number.isNaN(lastSent.getTime())) {
			return false;
		}
		try {
			if (localDateInTimeZone(lastSent, setting.timezone) === local.date) {
				return false;
			}
		} catch {
			return false;
		}
	}

	return true;
}

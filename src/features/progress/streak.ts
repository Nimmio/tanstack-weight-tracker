import { addDaysIso, daysBetweenIso } from "#/lib/dates";

/**
 * Sorts and deduplicates plain dates.
 *
 * @param dates - Input dates in any order.
 * @returns Unique dates in ascending order.
 */
function uniqueSortedDates(dates: string[]): string[] {
	return [...new Set(dates)].sort((a, b) => a.localeCompare(b));
}

/**
 * Counts consecutive logged days ending today, or ending yesterday when today
 * has not been logged yet. A pending today never breaks the streak.
 *
 * @param dates - Logged plain dates, in any order.
 * @param today - Today's plain date.
 * @returns Number of consecutive days in the current streak.
 */
export function currentStreak(dates: string[], today: string): number {
	const logged = new Set(dates.filter((date) => date <= today));
	let cursor = logged.has(today) ? today : addDaysIso(today, -1);
	let count = 0;

	while (logged.has(cursor)) {
		count += 1;
		cursor = addDaysIso(cursor, -1);
	}

	return count;
}

/**
 * Finds the longest run of consecutive logged days.
 *
 * @param dates - Logged plain dates, in any order.
 * @returns Length of the longest streak, or 0 without entries.
 */
export function longestStreak(dates: string[]): number {
	const sorted = uniqueSortedDates(dates);
	if (sorted.length === 0) return 0;

	let longest = 1;
	let current = 1;
	for (let index = 1; index < sorted.length; index += 1) {
		if (daysBetweenIso(sorted[index - 1], sorted[index]) === 1) {
			current += 1;
			longest = Math.max(longest, current);
		} else {
			current = 1;
		}
	}
	return longest;
}

/**
 * Counts distinct logged days in the seven-day window ending today.
 *
 * @param dates - Logged plain dates, in any order.
 * @param today - Today's plain date.
 * @returns Number of days logged from today-6 through today.
 */
export function weeklyConsistency(dates: string[], today: string): number {
	const start = addDaysIso(today, -6);
	const inWindow = new Set(
		dates.filter((date) => date >= start && date <= today),
	);
	return inWindow.size;
}

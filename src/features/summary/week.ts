import {
	type GoalLike,
	percentComplete,
	type WeightPoint,
} from "#/features/progress/calc";
import { currentStreak } from "#/features/progress/streak";
import { addDaysIso } from "#/lib/dates";

/** Summary metrics for one Monday-to-Sunday week. */
export type WeekSummary = {
	weekStart: string;
	weekEnd: string;
	startWeightKg: number;
	endWeightKg: number;
	changeKg: number;
	averageKg: number;
	entriesLogged: number;
	streak: number;
	goalProgress: number | null;
};

/**
 * Returns the Monday that starts the calendar week containing a date.
 *
 * @param iso - Any plain date.
 * @returns The Monday of that week.
 */
function mondayOfWeek(iso: string): string {
	const dayOfWeek = new Date(`${iso}T00:00:00.000Z`).getUTCDay();
	const daysSinceMonday = (dayOfWeek + 6) % 7;
	return addDaysIso(iso, -daysSinceMonday);
}

/**
 * Returns the Monday that starts the previous calendar week.
 *
 * @param today - Today's plain date.
 * @returns The previous week's Monday.
 */
export function lastWeekStart(today: string): string {
	return addDaysIso(mondayOfWeek(today), -7);
}

/**
 * Computes last-week metrics from entries in kilograms. Returns null when the
 * week has no weight entries. Streak is the consecutive run ending on the last
 * logged day of that week, and goal progress uses the goal's stored start
 * weight or the earliest entry.
 *
 * @param entries - Weight entries in any order.
 * @param goal - The user's goal, if any.
 * @param weekStart - Monday that starts the week.
 * @returns The weekly summary, or null for an empty week.
 */
export function weekSummary(
	entries: WeightPoint[],
	goal: GoalLike | null,
	weekStart: string,
): WeekSummary | null {
	const weekEnd = addDaysIso(weekStart, 6);
	const inWeek = entries
		.filter((entry) => entry.date >= weekStart && entry.date <= weekEnd)
		.sort((a, b) => a.date.localeCompare(b.date));
	if (inWeek.length === 0) return null;

	const first = inWeek[0];
	const last = inWeek[inWeek.length - 1];
	const startWeightKg = first.weightKg;
	const endWeightKg = last.weightKg;
	const averageKg =
		inWeek.reduce((sum, entry) => sum + entry.weightKg, 0) / inWeek.length;

	const sortedUpToWeek = entries
		.filter((entry) => entry.date <= weekEnd)
		.sort((a, b) => a.date.localeCompare(b.date));
	const overallStart = sortedUpToWeek[0]?.weightKg ?? null;
	const goalProgress = goal
		? percentComplete(endWeightKg, {
				...goal,
				startWeightKg: goal.startWeightKg ?? overallStart,
			})
		: null;

	return {
		weekStart,
		weekEnd,
		startWeightKg,
		endWeightKg,
		changeKg: endWeightKg - startWeightKg,
		averageKg,
		entriesLogged: inWeek.length,
		streak: currentStreak(
			entries.map((entry) => entry.date),
			last.date,
		),
		goalProgress,
	};
}

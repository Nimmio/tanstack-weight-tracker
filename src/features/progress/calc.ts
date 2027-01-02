import { addDaysIso } from "#/lib/dates";

export type WeightPoint = {
	date: string;
	weightKg: number;
};

export type GoalLike = {
	targetWeightKg: number;
	startWeightKg?: number | null;
	targetDate?: string | null;
	type?: "CUT" | "BULK" | "MAINTAIN";
	bandKg?: number | null;
	/** When the goal was set: an ISO timestamp or a plain date. */
	createdAt?: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const TREND_WINDOW_DAYS = 28;

/**
 * Sorts points by their plain date string without mutating the input.
 *
 * @param entries - Weight points.
 * @returns A new array in ascending date order.
 */
function sortByDate(entries: WeightPoint[]): WeightPoint[] {
	return [...entries].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Returns the most recent weight.
 *
 * @param entries - Weight points in any order.
 * @returns The latest weight in kilograms, or null when there are no entries.
 */
export function currentWeight(entries: WeightPoint[]): number | null {
	if (entries.length === 0) {
		return null;
	}
	const sorted = sortByDate(entries);
	return sorted[sorted.length - 1].weightKg;
}

/**
 * Determines whether the goal is to gain weight. The start weight decides the
 * direction; the goal type is used when the start is missing or equals the
 * target.
 *
 * @param goal - The goal.
 * @returns True when the target should be reached from below.
 */
function isGainingGoal(goal: GoalLike): boolean {
	const start = goal.startWeightKg ?? goal.targetWeightKg;
	return start === goal.targetWeightKg
		? goal.type === "BULK"
		: goal.targetWeightKg > start;
}

/**
 * Calculates the absolute distance left to the target.
 *
 * @param currentKg - Current weight in kilograms.
 * @param goal - The user's goal.
 * @returns Kilograms remaining, clamped at zero when the goal is reached.
 */
export function remainingKg(currentKg: number, goal: GoalLike): number {
	if (goal.type === "MAINTAIN") {
		const band = Math.max(0, goal.bandKg ?? 1);
		const low = goal.targetWeightKg - band;
		const high = goal.targetWeightKg + band;
		if (currentKg >= low && currentKg <= high) return 0;
		return currentKg < low ? low - currentKg : currentKg - high;
	}
	const remaining = isGainingGoal(goal)
		? goal.targetWeightKg - currentKg
		: currentKg - goal.targetWeightKg;
	return Math.max(0, remaining);
}

/**
 * Checks whether the current weight has reached or passed the target.
 *
 * @param currentKg - Current weight in kilograms.
 * @param goal - The user's goal.
 * @returns True when no weight remains to the target.
 */
export function isGoalReached(currentKg: number, goal: GoalLike): boolean {
	return remainingKg(currentKg, goal) === 0;
}

/**
 * Calculates progress from the start weight to the target. Returns 100 exactly
 * when {@link isGoalReached} is true, so a maintain goal counts its band.
 *
 * @param currentKg - Current weight in kilograms.
 * @param goal - The user's goal, including an optional start weight.
 * @returns A percentage from 0 to 100.
 */
export function percentComplete(currentKg: number, goal: GoalLike): number {
	const remaining = remainingKg(currentKg, goal);
	if (remaining === 0) {
		return 100;
	}
	const start = goal.startWeightKg;
	const total =
		start === null || start === undefined ? 0 : remainingKg(start, goal);
	if (total === 0) {
		return 0;
	}
	return Math.max(0, ((total - remaining) / total) * 100);
}

/**
 * Returns points inside the trend window that ends today. Entries dated after
 * today are left out.
 *
 * @param entries - Weight points.
 * @param today - Today's plain date.
 * @returns Points from the last 28 days in ascending date order.
 */
function recentPoints(entries: WeightPoint[], today: string): WeightPoint[] {
	const cutoff = addDaysIso(today, -TREND_WINDOW_DAYS);
	return sortByDate(entries).filter(
		(point) => point.date >= cutoff && point.date <= today,
	);
}

/**
 * Returns the number of whole days between two plain dates.
 *
 * @param from - Earlier plain date.
 * @param to - Later plain date.
 * @returns The difference in days.
 */
function daysBetween(from: string, to: string): number {
	return (
		(new Date(`${to}T00:00:00Z`).getTime() -
			new Date(`${from}T00:00:00Z`).getTime()) /
		DAY_MS
	);
}

/**
 * Estimates the recent rate of change in kilograms per week using a
 * least-squares linear regression over the 28 days up to today, so an old
 * trend expires after a long break.
 *
 * @param entries - Weight points in any order.
 * @param today - Today's plain date in the user's calendar.
 * @returns Kilograms per week, or null with fewer than three recent points,
 * a window shorter than seven days, or an undefined slope.
 */
export function weeklyTrend(
	entries: WeightPoint[],
	today: string,
): number | null {
	const points = recentPoints(entries, today);
	if (points.length < 3) {
		return null;
	}

	const first = points[0];
	const last = points[points.length - 1];
	if (daysBetween(first.date, last.date) < 7) {
		return null;
	}

	const xs = points.map((point) => daysBetween(first.date, point.date));
	const ys = points.map((point) => point.weightKg);
	const n = points.length;
	const meanX = xs.reduce((sum, x) => sum + x, 0) / n;
	const meanY = ys.reduce((sum, y) => sum + y, 0) / n;
	const numerator = xs.reduce(
		(sum, x, index) => sum + (x - meanX) * (ys[index] - meanY),
		0,
	);
	const denominator = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
	if (denominator === 0) {
		return null;
	}

	return (numerator / denominator) * 7;
}

/**
 * Projects when the target will be reached at the recent rate of change.
 *
 * @param entries - Weight points in any order.
 * @param goal - The user's goal.
 * @param today - Today's plain date in the user's calendar.
 * @returns The estimated target date, or null when no sensible estimate exists.
 */
export function estimatedGoalDate(
	entries: WeightPoint[],
	goal: GoalLike,
	today: string,
): string | null {
	const current = currentWeight(entries);
	const trend = weeklyTrend(entries, today);

	if (current === null || trend === null || trend === 0) {
		return null;
	}

	const remaining = goal.targetWeightKg - current;
	if (remaining === 0) {
		return null;
	}

	// The trend must point toward the target.
	if (Math.sign(remaining) !== Math.sign(trend)) {
		return null;
	}

	const days = Math.ceil((remaining / trend) * 7);
	if (days <= 0 || days > 3650) {
		return null;
	}

	const target = new Date(`${today}T00:00:00Z`);
	target.setUTCDate(target.getUTCDate() + days);
	return target.toISOString().slice(0, 10);
}

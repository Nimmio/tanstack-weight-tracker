import { formatIsoDate } from "#/lib/dates";

export type WeightPoint = {
	date: string;
	weightKg: number;
};

export type GoalLike = {
	targetWeightKg: number;
	startWeightKg?: number | null;
	targetDate?: string | null;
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
 * Determines whether the goal is to gain weight.
 *
 * @param goal - The goal.
 * @returns True when the target is above the start weight.
 */
function isGainingGoal(goal: GoalLike): boolean {
	return (
		goal.startWeightKg !== null &&
		goal.startWeightKg !== undefined &&
		goal.targetWeightKg > goal.startWeightKg
	);
}

/**
 * Calculates the absolute distance left to the target.
 *
 * @param currentKg - Current weight in kilograms.
 * @param goal - The user's goal.
 * @returns Kilograms remaining, clamped at zero when the goal is reached.
 */
export function remainingKg(currentKg: number, goal: GoalLike): number {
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
 * Calculates progress from the start weight to the target.
 *
 * @param currentKg - Current weight in kilograms.
 * @param goal - The user's goal, including an optional start weight.
 * @returns A percentage from 0 to 100.
 */
export function percentComplete(currentKg: number, goal: GoalLike): number {
	const start = goal.startWeightKg;
	if (start === null || start === undefined || start === goal.targetWeightKg) {
		return currentKg === goal.targetWeightKg ? 100 : 0;
	}

	const total = Math.abs(goal.targetWeightKg - start);
	const travelled = isGainingGoal(goal) ? currentKg - start : start - currentKg;
	return Math.min(100, Math.max(0, (travelled / total) * 100));
}

/**
 * Returns points inside the recent trend window.
 *
 * @param entries - Weight points.
 * @returns Points from the last 28 days.
 */
function recentPoints(entries: WeightPoint[]): WeightPoint[] {
	const sorted = sortByDate(entries);
	if (sorted.length === 0) {
		return [];
	}
	const latest = new Date(`${sorted[sorted.length - 1].date}T00:00:00Z`);
	const cutoff = latest.getTime() - TREND_WINDOW_DAYS * DAY_MS;
	return sorted.filter(
		(point) => new Date(`${point.date}T00:00:00Z`).getTime() >= cutoff,
	);
}

/**
 * Estimates the recent rate of change in kilograms per week.
 *
 * @param entries - Weight points in any order.
 * @returns Kilograms per week, or null with fewer than two recent points.
 */
export function weeklyTrend(entries: WeightPoint[]): number | null {
	const points = recentPoints(entries);
	if (points.length < 2) {
		return null;
	}

	const first = points[0];
	const last = points[points.length - 1];
	const days =
		(new Date(`${last.date}T00:00:00Z`).getTime() -
			new Date(`${first.date}T00:00:00Z`).getTime()) /
		DAY_MS;

	if (days <= 0) {
		return null;
	}

	return ((last.weightKg - first.weightKg) / days) * 7;
}

/**
 * Projects when the target will be reached at the recent rate of change.
 *
 * @param entries - Weight points in any order.
 * @param goal - The user's goal.
 * @param today - Today's plain date, injectable for tests.
 * @returns The estimated target date, or null when no sensible estimate exists.
 */
export function estimatedGoalDate(
	entries: WeightPoint[],
	goal: GoalLike,
	today = formatIsoDate(new Date()),
): string | null {
	const current = currentWeight(entries);
	const trend = weeklyTrend(entries);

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

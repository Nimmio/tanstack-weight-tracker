import type { WeightUnit } from "#/features/settings/schemas";
import { formatIsoDate } from "#/lib/dates";
import { niceStep } from "#/lib/nice-step";
import { toDisplay } from "#/lib/units";
import { type GoalLike, isGoalReached, type WeightPoint } from "./calc";

/** A stretch of the scale; `from` is never larger than `to`. */
export type ScaleRange = { from: number; to: number };

/** Everything needed to draw the goal scale, in display units. */
export type GoalScaleModel = {
	min: number;
	max: number;
	current: number;
	goal: number;
	start: number | null;
	/** The distance already covered from the start toward the goal. */
	covered: ScaleRange | null;
	/** The target band of a maintain goal. */
	band: ScaleRange | null;
	ticks: Array<{ value: number; major: boolean }>;
};

const MAX_MAJOR_INTERVALS = 5;
const MIN_SPAN = 1;
const MIN_TICK = 0.1;
const DEFAULT_BAND_KG = 1;
const EPSILON = 1e-6;

/**
 * Fills a missing start weight, so progress can be shown for goals saved
 * without one. Uses the weight that was current when the goal was set, or the
 * oldest entry when nothing was logged by then. A weight that is already past
 * the target says nothing about the direction, so the start stays unknown and
 * the goal type decides.
 *
 * @param goal - The user's goal.
 * @param entries - Weight points in any order.
 * @returns The goal with the best known start weight.
 */
export function withStartWeight<T extends GoalLike>(
	goal: T,
	entries: WeightPoint[],
): T {
	if (goal.startWeightKg !== null && goal.startWeightKg !== undefined) {
		return goal;
	}
	const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
	const setOn = goal.createdAt ? plainDate(goal.createdAt) : null;
	const known =
		setOn === null
			? undefined
			: sorted.filter((entry) => entry.date <= setOn).at(-1);
	const startWeightKg = (known ?? sorted[0])?.weightKg ?? null;
	const contradicts =
		startWeightKg !== null &&
		((goal.type === "CUT" && startWeightKg < goal.targetWeightKg) ||
			(goal.type === "BULK" && startWeightKg > goal.targetWeightKg));
	return { ...goal, startWeightKg: contradicts ? null : startWeightKg };
}

/**
 * Converts a timestamp to the local calendar day; plain dates stay unchanged.
 *
 * @param value - An ISO timestamp or a plain date.
 * @returns The plain date.
 */
function plainDate(value: string): string {
	return value.length === 10 ? value : formatIsoDate(new Date(value));
}

/**
 * Builds round tick marks inside a range.
 *
 * @param min - Lower end of the scale.
 * @param max - Upper end of the scale.
 * @returns Ticks in ascending order.
 */
function buildTicks(min: number, max: number): GoalScaleModel["ticks"] {
	const step = niceStep(max - min, MAX_MAJOR_INTERVALS);
	const startsWithTwo = String(step).replace(/[0.]/g, "") === "2";
	const minor = Math.max(MIN_TICK, step / (startsWithTwo ? 4 : 5));
	const perMajor = Math.round(step / minor);
	const first = Math.ceil(min / minor - EPSILON);
	const last = Math.floor(max / minor + EPSILON);
	return Array.from({ length: last - first + 1 }, (_, offset) => {
		const index = first + offset;
		return {
			value: Number((index * minor).toFixed(2)),
			major: index % perMajor === 0,
		};
	});
}

/**
 * Describes the scale between start, current weight, and goal. Lower weights
 * are always on the left.
 *
 * @param currentKg - Current weight in kilograms.
 * @param goal - The user's goal, with its start weight when known.
 * @param unit - The display unit.
 * @returns The scale in display units.
 */
export function buildGoalScale(
	currentKg: number,
	goal: GoalLike,
	unit: WeightUnit,
): GoalScaleModel {
	const current = toDisplay(currentKg, unit);
	const target = toDisplay(goal.targetWeightKg, unit);
	let start: number | null = null;
	let covered: ScaleRange | null = null;
	let band: ScaleRange | null = null;
	const values = [current, target];

	if (goal.type === "MAINTAIN") {
		const bandKg = Math.max(0, goal.bandKg ?? DEFAULT_BAND_KG);
		const edge = (factor: number) =>
			toDisplay(Math.max(0, goal.targetWeightKg + factor * bandKg), unit);
		band = { from: edge(-1), to: edge(1) };
		values.push(edge(-2), edge(2));
	} else if (goal.startWeightKg !== null && goal.startWeightKg !== undefined) {
		const startValue = toDisplay(goal.startWeightKg, unit);
		if (startValue !== target) {
			start = startValue;
			values.push(startValue);
			const end = isGoalReached(currentKg, goal) ? target : current;
			const direction = Math.sign(target - startValue);
			if (direction * (end - startValue) > 0) {
				covered = {
					from: Math.min(startValue, end),
					to: Math.max(startValue, end),
				};
			}
		}
	}

	let min = Math.min(...values);
	let max = Math.max(...values);
	const missing = MIN_SPAN - (max - min);
	if (missing > 0) {
		min -= missing / 2;
		max += missing / 2;
	}

	return {
		min,
		max,
		current,
		goal: target,
		start,
		covered,
		band,
		ticks: buildTicks(min, max),
	};
}

/**
 * Converts a value to its position on the scale.
 *
 * @param model - The scale.
 * @param value - A value in display units.
 * @returns The position from 0 to 100.
 */
export function scalePercent(model: GoalScaleModel, value: number): number {
	const percent = ((value - model.min) / (model.max - model.min)) * 100;
	return Math.min(100, Math.max(0, percent));
}

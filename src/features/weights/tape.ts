import type { WeightUnit } from "#/features/settings/schemas";
import { kgToLb } from "#/lib/units";
import { MAX_WEIGHT_KG, MIN_WEIGHT_KG } from "./schemas";

/** Width of one 0.1 step on the tape. */
export const TAPE_STEP_PX = 10;

/** One mark on the tape, positioned relative to the needle. */
export type TapeTick = {
	value: number;
	offsetPx: number;
	kind: "major" | "half" | "minor";
};

// All math runs in whole tenths so repeated steps never drift.
const toTenths = (value: number) => Math.round(value * 10);

/**
 * Smallest and largest weight on the tape, rounded inwards to one decimal so
 * every reachable value passes validation.
 *
 * @param unit - The user's display unit.
 * @returns The limits in the display unit.
 */
export function tapeBounds(unit: WeightUnit): { min: number; max: number } {
	if (unit === "KG") {
		return { min: MIN_WEIGHT_KG, max: MAX_WEIGHT_KG };
	}
	return {
		min: Math.ceil(kgToLb(MIN_WEIGHT_KG) * 10) / 10,
		max: Math.floor(kgToLb(MAX_WEIGHT_KG) * 10) / 10,
	};
}

/**
 * Value under the needle after a drag. Dragging right moves the tape right and
 * lowers the value.
 *
 * @param startValue - Value when the drag began.
 * @param deltaX - Horizontal distance in pixels since then.
 * @param bounds - Limits in the display unit.
 * @returns The new value with one decimal.
 */
export function tapeValueAfterDrag(
	startValue: number,
	deltaX: number,
	bounds: { min: number; max: number },
): number {
	const tenths = toTenths(startValue) - Math.round(deltaX / TAPE_STEP_PX);
	return (
		Math.min(toTenths(bounds.max), Math.max(toTenths(bounds.min), tenths)) / 10
	);
}

/**
 * Marks around a value. The default radius covers the widest drawer, so the
 * tape needs no measuring.
 *
 * @param value - Value under the needle.
 * @param radius - Number of marks on each side.
 * @returns The marks from left to right.
 */
export function tapeTicks(value: number, radius = 40): TapeTick[] {
	const center = toTenths(value);
	return Array.from({ length: radius * 2 + 1 }, (_, index) => {
		const tenths = center - radius + index;
		const kind =
			tenths % 10 === 0 ? "major" : tenths % 5 === 0 ? "half" : "minor";
		return {
			value: tenths / 10,
			offsetPx: (index - radius) * TAPE_STEP_PX,
			kind,
		};
	});
}

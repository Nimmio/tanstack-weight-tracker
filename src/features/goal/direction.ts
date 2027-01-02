import type { GoalType } from "./schemas";

/**
 * Suggests the goal type that fits the direction of a target. Progress is
 * measured from the start weight, so a cut above it can never advance.
 *
 * @param type - The chosen goal type.
 * @param targetKg - Target weight in kilograms.
 * @param referenceKg - Start weight, or the current weight without one.
 * @returns The opposite type when the target contradicts the chosen one.
 */
export function suggestGoalType(
	type: GoalType,
	targetKg: number,
	referenceKg: number,
): "CUT" | "BULK" | null {
	if (type === "CUT" && targetKg > referenceKg) return "BULK";
	if (type === "BULK" && targetKg < referenceKg) return "CUT";
	return null;
}

import type { WeightPoint } from "#/features/progress/calc";
import { daysBetweenIso } from "#/lib/dates";

/**
 * Finds the weight that belongs to a photo: the entry of the same day, else the
 * closest one within `maxDays`. On a tie the earlier day wins.
 *
 * @param entries - Weight points in any order.
 * @param date - The photo's plain date.
 * @param maxDays - Largest accepted distance in days.
 * @returns The matching entry, or null.
 */
export function nearestWeight(
	entries: readonly WeightPoint[],
	date: string,
	maxDays = 3,
): WeightPoint | null {
	let best: WeightPoint | null = null;
	let bestDistance = Number.POSITIVE_INFINITY;
	for (const entry of entries) {
		const distance = Math.abs(daysBetweenIso(date, entry.date));
		if (distance > maxDays) continue;
		if (
			distance < bestDistance ||
			(distance === bestDistance && best && entry.date < best.date)
		) {
			best = entry;
			bestDistance = distance;
		}
	}
	return best;
}

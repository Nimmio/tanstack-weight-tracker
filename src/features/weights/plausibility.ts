import type { WeightPoint } from "#/features/progress/calc";
import { daysBetweenIso } from "#/lib/dates";

/** The entry a new weight was compared with, and how far apart they are. */
export type UnusualWeight = { date: string; weightKg: number; diffKg: number };

// Absorbs floating-point noise so a difference of exactly 3.0 kg passes.
const TOLERANCE_KG = 1e-6;

/** Largest plausible change in kilograms over a number of days. */
function plausibleChangeKg(days: number): number {
	return Math.min(10, 3 + 0.3 * (days - 1));
}

/**
 * Finds the nearest entry when the new weight is implausibly far from it.
 * Entries on the same day are ignored, so correcting a typo never warns. When
 * two entries are equally near in time, the one closer in weight counts.
 *
 * @param candidate - The weight about to be saved.
 * @param entries - Entries to compare with, in any order.
 * @returns The compared entry, or null when the weight looks plausible.
 */
export function findUnusualWeight(
	candidate: WeightPoint,
	entries: readonly WeightPoint[],
): UnusualWeight | null {
	let nearest: (UnusualWeight & { days: number }) | null = null;
	for (const { date, weightKg } of entries) {
		const days = Math.abs(daysBetweenIso(candidate.date, date));
		if (days === 0) continue;
		const diffKg = Math.abs(candidate.weightKg - weightKg);
		if (
			!nearest ||
			days < nearest.days ||
			(days === nearest.days && diffKg < nearest.diffKg)
		) {
			nearest = { date, weightKg, diffKg, days };
		}
	}
	if (
		!nearest ||
		nearest.diffKg <= plausibleChangeKg(nearest.days) + TOLERANCE_KG
	) {
		return null;
	}
	const { date, weightKg, diffKg } = nearest;
	return { date, weightKg, diffKg };
}

/**
 * Finds import rows that look unusual next to the imported and stored entries.
 * Sorts once and compares direct neighbours, so large files stay fast.
 *
 * @param rows - Valid import rows, at most one per day.
 * @param existing - The user's stored entries.
 * @returns The unusual rows, oldest first.
 */
export function findUnusualRows(
	rows: readonly WeightPoint[],
	existing: readonly WeightPoint[],
): WeightPoint[] {
	const imported = new Set(rows);
	const byDate = new Map<string, WeightPoint>();
	for (const entry of existing) byDate.set(entry.date, entry);
	for (const row of rows) byDate.set(row.date, row);
	const sorted = [...byDate.values()].sort((a, b) =>
		a.date < b.date ? -1 : 1,
	);
	return sorted.filter(
		(entry, index) =>
			imported.has(entry) &&
			findUnusualWeight(
				entry,
				[sorted[index - 1], sorted[index + 1]].filter(Boolean),
			) !== null,
	);
}

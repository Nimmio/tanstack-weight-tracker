export type ChangeEntry = {
	id: string;
	date: string;
	weightKg: number;
};

/**
 * Computes each entry's weight change relative to the chronologically previous
 * entry in the full list. Call this with the unfiltered entries so a sorted or
 * month-filtered view keeps the same deltas as the complete history.
 *
 * @param entries - All weight entries for the user, in any order.
 * @returns A map from entry id to the kilogram delta, or null for the first entry.
 */
export function computeChanges(
	entries: ReadonlyArray<ChangeEntry>,
): Map<string, number | null> {
	const ascending = [...entries].sort((a, b) =>
		a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date),
	);

	const changes = new Map<string, number | null>();
	let previousWeight: number | null = null;

	for (const entry of ascending) {
		changes.set(
			entry.id,
			previousWeight === null ? null : entry.weightKg - previousWeight,
		);
		previousWeight = entry.weightKg;
	}

	return changes;
}

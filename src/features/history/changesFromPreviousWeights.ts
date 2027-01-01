/** Minimal page item shape needed to derive per-entry changes. */
export type PreviousWeightItem = {
	id: string;
	weightKg: number;
	/** Weight of the chronologically previous entry across the full history. */
	previousWeightKg: number | null;
};

/**
 * Derives each entry's weight delta from the server-provided
 * `previousWeightKg`. Because the server resolves the previous weight from the
 * complete history, deltas stay correct across page and month boundaries
 * without loading every entry.
 *
 * @param items - Loaded page items in any order.
 * @returns A map from entry id to the kilogram delta, or null for the first entry.
 */
export function changesFromPreviousWeights(
	items: ReadonlyArray<PreviousWeightItem>,
): Map<string, number | null> {
	const changes = new Map<string, number | null>();
	for (const item of items) {
		changes.set(
			item.id,
			item.previousWeightKg === null
				? null
				: item.weightKg - item.previousWeightKg,
		);
	}
	return changes;
}

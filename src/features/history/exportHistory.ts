import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { filterByMonth } from "./monthFilter";

/**
 * Sorts entries by date in the requested display order.
 *
 * @param entries - Entries to sort.
 * @param newestFirst - Descending when true, ascending otherwise.
 * @returns A new sorted array.
 */
export function sortHistoryEntries<T extends { date: string }>(
	entries: readonly T[],
	newestFirst: boolean,
): T[] {
	return [...entries].sort((a, b) =>
		newestFirst ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
	);
}

/**
 * Loads the complete history once and returns the entries matching the active
 * filter in display order. Used for CSV export so the file contains every
 * matching entry, not only the pages already fetched by infinite scrolling.
 *
 * @param fetchAll - Loads the user's full history.
 * @param month - Active month key or `ALL_MONTHS`.
 * @param newestFirst - Current sort selection.
 * @returns Filtered, sorted entries for export.
 */
export async function loadFilteredHistory(
	fetchAll: () => Promise<WeightEntryDto[]>,
	month: string,
	newestFirst: boolean,
): Promise<WeightEntryDto[]> {
	const all = await fetchAll();
	return sortHistoryEntries(filterByMonth(all, month), newestFirst);
}

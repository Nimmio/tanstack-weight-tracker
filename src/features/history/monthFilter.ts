/** Sentinel value for the "all months" filter option. */
export const ALL_MONTHS = "all";

/**
 * Keeps a selected month usable after the data changes. When the last entry of
 * the selected month is deleted, fall back to "all" instead of a missing option.
 *
 * @param month - The currently selected month or `ALL_MONTHS`.
 * @param months - Month options derived from the current entries.
 * @returns A value that is guaranteed to exist among the select options.
 */
export function resolveEffectiveMonth(
	month: string,
	months: readonly string[],
): string {
	if (month === ALL_MONTHS || months.includes(month)) {
		return month;
	}
	return ALL_MONTHS;
}

/**
 * Filters entries by a `YYYY-MM` month key.
 *
 * @param entries - Entries with plain `YYYY-MM-DD` dates.
 * @param month - Month key or `ALL_MONTHS`.
 * @returns The matching entries in their original order.
 */
export function filterByMonth<T extends { date: string }>(
	entries: readonly T[],
	month: string,
): T[] {
	if (month === ALL_MONTHS) {
		return [...entries];
	}
	return entries.filter((entry) => entry.date.startsWith(month));
}

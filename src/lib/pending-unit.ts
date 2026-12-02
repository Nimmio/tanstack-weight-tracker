export type PendingWeightUnit = "KG" | "LB";

const STORAGE_KEY = "weight-tracker.pending-unit";

/**
 * Remembers the unit chosen during sign-up until the user can sign in.
 *
 * @param unit - The preferred weight unit.
 */
export function setPendingUnit(unit: PendingWeightUnit): void {
	try {
		window.localStorage.setItem(STORAGE_KEY, unit);
	} catch {
		// Storage can be unavailable in private browsing; the default unit is fine.
	}
}

/**
 * Reads and removes the unit chosen during sign-up.
 *
 * @returns The pending unit, or null when there is none.
 */
export function takePendingUnit(): PendingWeightUnit | null {
	try {
		const value = window.localStorage.getItem(STORAGE_KEY);
		window.localStorage.removeItem(STORAGE_KEY);
		return value === "KG" || value === "LB" ? value : null;
	} catch {
		return null;
	}
}

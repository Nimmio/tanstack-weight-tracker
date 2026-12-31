import { useSyncExternalStore } from "react";

const DISMISS_KEY_PREFIX = "weight-tracker.week-summary.";
const listeners = new Set<() => void>();

/**
 * Computes the localStorage key for a week's dismissal flag.
 *
 * @param weekStart - Monday that starts the week.
 * @returns The storage key.
 */
function dismissKey(weekStart: string): string {
	return `${DISMISS_KEY_PREFIX}${weekStart}`;
}

/**
 * Reads the dismissal flag without throwing when storage is unavailable.
 *
 * @param weekStart - Monday that starts the week.
 * @returns True when the card was dismissed for that week.
 */
function readDismissed(weekStart: string): boolean {
	try {
		return window.localStorage.getItem(dismissKey(weekStart)) === "1";
	} catch {
		return false;
	}
}

/**
 * Subscribes to in-tab dismissal changes.
 *
 * @param listener - Callback invoked when a card is dismissed.
 * @returns Unsubscribe function.
 */
function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

/**
 * Marks a week summary as dismissed and notifies mounted cards.
 *
 * @param weekStart - Monday that starts the week.
 */
export function dismissWeekSummary(weekStart: string): void {
	try {
		window.localStorage.setItem(dismissKey(weekStart), "1");
	} catch {
		// Ignore storage failures; dismissal still applies for this session.
	}
	for (const listener of listeners) {
		listener();
	}
}

/**
 * Reads the dismissed state synchronously on the client and safely during SSR
 * via `useSyncExternalStore`, so a dismissed card never flashes on mount.
 *
 * @param weekStart - Monday that starts the week.
 * @returns True when the card should be hidden for that week.
 */
export function useWeekSummaryDismissed(weekStart: string): boolean {
	return useSyncExternalStore(
		subscribe,
		() => readDismissed(weekStart),
		() => false,
	);
}

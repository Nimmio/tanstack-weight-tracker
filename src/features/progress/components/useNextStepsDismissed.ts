import { useSyncExternalStore } from "react";

const NEXT_STEPS_DISMISS_KEY = "weight-tracker.next-steps.dismissed";
const listeners = new Set<() => void>();

/**
 * Reads the next-steps dismissal flag without throwing during SSR or when
 * storage is unavailable.
 *
 * @returns True when the card was dismissed.
 */
function readDismissed(): boolean {
	try {
		return window.localStorage.getItem(NEXT_STEPS_DISMISS_KEY) === "1";
	} catch {
		return false;
	}
}

/**
 * Subscribes to in-tab dismissal changes.
 *
 * @param listener - Callback invoked when the card is dismissed.
 * @returns Unsubscribe function.
 */
function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

/**
 * Marks the next-steps card as dismissed and notifies mounted cards.
 */
export function dismissNextSteps(): void {
	try {
		window.localStorage.setItem(NEXT_STEPS_DISMISS_KEY, "1");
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
 * @returns True when the next-steps card should stay hidden.
 */
export function useNextStepsDismissed(): boolean {
	return useSyncExternalStore(subscribe, readDismissed, () => false);
}

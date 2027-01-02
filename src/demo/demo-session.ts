import { useSyncExternalStore } from "react";
import { extractLocaleFromNavigator } from "#/paraglide/runtime";
import { resetState } from "./store";
import { dropAllUploads } from "./uploads";

type DemoLocale = "en" | "de";

const LOCALE_KEY = "weight-tracker-demo.locale";

const listeners = new Set<() => void>();
let revision = 0;
let locale: DemoLocale | undefined;

/** Rebuilds the whole app, like a page reload would. */
function restartApp(): void {
	revision += 1;
	for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

function savedLocale(): string | null {
	try {
		return window.localStorage.getItem(LOCALE_KEY);
	} catch {
		return null;
	}
}

/**
 * Returns the language: the visitor's choice, otherwise the browser language.
 * The demo has no server and runs in any folder, so the language is not part of
 * the address like in the real app.
 *
 * @returns The current language.
 */
export function getDemoLocale(): DemoLocale {
	if (!locale) {
		const wanted = savedLocale() ?? extractLocaleFromNavigator();
		locale = wanted === "de" ? "de" : "en";
	}
	return locale;
}

/**
 * Switches the language and remembers it for the next visit.
 *
 * @param next - The chosen language.
 */
export function switchDemoLocale(next: DemoLocale): void {
	locale = next;
	try {
		window.localStorage.setItem(LOCALE_KEY, next);
	} catch {
		// Without storage the choice lasts until the next reload.
	}
	restartApp();
}

/** Brings back the sample data and shows it. */
export function resetDemo(): void {
	dropAllUploads();
	resetState();
	restartApp();
}

/**
 * Subscribes to restarts of the app.
 *
 * @returns A number that changes with every restart.
 */
export function useDemoRevision(): number {
	return useSyncExternalStore(subscribe, () => revision);
}

/**
 * Subscribes to the language.
 *
 * @returns The current language.
 */
export function useDemoLocale(): DemoLocale {
	return useSyncExternalStore(subscribe, getDemoLocale);
}

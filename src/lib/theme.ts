/** Theme modes available to the user. "auto" follows the operating system. */
export type ThemeMode = "light" | "dark" | "auto";

/** Local storage key also used by the boot script in the root route. */
const THEME_STORAGE_KEY = "theme";

/**
 * Reads the saved theme mode from local storage.
 *
 * @returns The stored mode, or "auto" when nothing valid is stored.
 */
export function getInitialMode(): ThemeMode {
	if (typeof window === "undefined") {
		return "auto";
	}

	const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
	if (stored === "light" || stored === "dark" || stored === "auto") {
		return stored;
	}

	return "auto";
}

/**
 * Applies a theme mode to the document and keeps the boot script's attributes
 * in sync. Does not persist the choice; callers decide when to save it.
 *
 * @param mode - The theme mode to apply.
 */
export function applyThemeMode(mode: ThemeMode): void {
	const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
	const resolved = mode === "auto" ? (prefersDark ? "dark" : "light") : mode;

	document.documentElement.classList.remove("light", "dark");
	document.documentElement.classList.add(resolved);

	if (mode === "auto") {
		document.documentElement.removeAttribute("data-theme");
	} else {
		document.documentElement.setAttribute("data-theme", mode);
	}

	document.documentElement.style.colorScheme = resolved;
}

/**
 * Applies a theme mode and remembers it for the next visit.
 *
 * @param mode - The theme mode to save and apply.
 */
export function setThemeMode(mode: ThemeMode): void {
	window.localStorage.setItem(THEME_STORAGE_KEY, mode);
	applyThemeMode(mode);
}

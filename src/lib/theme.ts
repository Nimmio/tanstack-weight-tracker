/** Theme modes available to the user. "auto" follows the operating system. */
export type ThemeMode = "light" | "dark" | "auto";

/** Local storage key also used by the boot script below. */
const THEME_STORAGE_KEY = "theme";

/** Inline script that applies the saved theme before the first paint. */
export const THEME_INIT_SCRIPT = `(function(){try{var stored=window.localStorage.getItem('theme');var mode=(stored==='light'||stored==='dark'||stored==='auto')?stored:'auto';var prefersDark=window.matchMedia('(prefers-color-scheme: dark)').matches;var resolved=mode==='auto'?(prefersDark?'dark':'light'):mode;var root=document.documentElement;root.classList.remove('light','dark');root.classList.add(resolved);if(mode==='auto'){root.removeAttribute('data-theme')}else{root.setAttribute('data-theme',mode)}root.style.colorScheme=resolved;}catch(e){}})();`;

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

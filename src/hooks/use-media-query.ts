import { useEffect, useState } from "react";

/**
 * Subscribes to a CSS media query on the client.
 *
 * @param query - A media query such as "(min-width: 768px)".
 * @returns Whether the query currently matches.
 */
export function useMediaQuery(query: string): boolean {
	// Start false on both server and client so hydration is stable, then update
	// after mount when the real media query is available.
	const [matches, setMatches] = useState(false);

	useEffect(() => {
		const mediaQuery = window.matchMedia(query);
		const onChange = () => setMatches(mediaQuery.matches);
		onChange();
		mediaQuery.addEventListener("change", onChange);
		return () => mediaQuery.removeEventListener("change", onChange);
	}, [query]);

	return matches;
}

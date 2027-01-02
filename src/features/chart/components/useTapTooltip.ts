import { type PointerEvent, useEffect, useRef, useState } from "react";

/**
 * Keeps a chart tooltip open after a tap. Browsers report a mouse leaving the
 * chart right after a tap, which would hide the tooltip at once. It stays until
 * the user taps somewhere else; mouse and keyboard keep the normal behaviour.
 *
 * @returns The ref and handler for the chart's wrapper, and the value for the
 * tooltip's `active` prop.
 */
export function useTapTooltip() {
	const ref = useRef<HTMLDivElement>(null);
	const [tapped, setTapped] = useState(false);

	useEffect(() => {
		if (!tapped) return;
		const release = (event: globalThis.PointerEvent) => {
			const inside =
				event.target instanceof Node && ref.current?.contains(event.target);
			if (!inside || event.pointerType === "mouse") setTapped(false);
		};
		document.addEventListener("pointerdown", release, true);
		return () => document.removeEventListener("pointerdown", release, true);
	}, [tapped]);

	return {
		ref,
		// A scroll gesture ends in pointercancel, so only real taps arrive here.
		onPointerUp: (event: PointerEvent) => {
			if (event.pointerType !== "mouse") setTapped(true);
		},
		active: tapped || undefined,
	};
}

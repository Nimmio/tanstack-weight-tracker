import { type PointerEvent, useEffect, useRef, useState } from "react";

/**
 * Checks whether a tap can select a point: not on the axes, where the chart
 * would show the previous point again, and not on a photo marker, which opens
 * the photos instead.
 *
 * @param event - The pointer event of the tap.
 * @param chart - The chart's wrapper.
 * @returns True when the tap should keep the tooltip open.
 */
function isOnPlot(event: PointerEvent, chart: HTMLElement | null): boolean {
	if (
		event.target instanceof Element &&
		event.target.closest(".chart-photo-marker")
	) {
		return false;
	}
	const plot = chart
		?.querySelector(".recharts-cartesian-grid")
		?.getBoundingClientRect();
	if (!plot) return false;
	return (
		event.clientX >= plot.left &&
		event.clientX <= plot.right &&
		event.clientY >= plot.top &&
		event.clientY <= plot.bottom
	);
}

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
			if (event.pointerType === "mouse") return;
			setTapped(isOnPlot(event, ref.current));
		},
		active: tapped || undefined,
	};
}

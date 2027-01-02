import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useTapTooltip } from "./useTapTooltip";

function Probe() {
	const { ref, onPointerUp, active } = useTapTooltip();
	return (
		<>
			<div ref={ref} onPointerUp={onPointerUp} data-testid="chart">
				{String(active)}
			</div>
			<button type="button">Outside</button>
		</>
	);
}

const tap = (element: HTMLElement, pointerType: string) => {
	fireEvent.pointerDown(element, { pointerType });
	fireEvent.pointerUp(element, { pointerType });
};

describe("useTapTooltip", () => {
	it("keeps the tooltip open over several taps until one lands outside", () => {
		render(<Probe />);
		const chart = screen.getByTestId("chart");
		expect(chart).toHaveTextContent("undefined");

		tap(chart, "touch");
		tap(chart, "touch");
		expect(chart).toHaveTextContent("true");

		tap(screen.getByRole("button"), "touch");
		expect(chart).toHaveTextContent("undefined");
	});

	it("leaves the mouse alone", () => {
		render(<Probe />);
		const chart = screen.getByTestId("chart");
		tap(chart, "mouse");
		expect(chart).toHaveTextContent("undefined");
	});
});

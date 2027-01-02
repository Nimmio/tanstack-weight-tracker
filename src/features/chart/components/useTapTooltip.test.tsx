import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useTapTooltip } from "./useTapTooltip";

function Probe() {
	const { ref, onPointerUp, active } = useTapTooltip();
	return (
		<>
			<div ref={ref} onPointerUp={onPointerUp} data-testid="chart">
				<span data-testid="state">{String(active)}</span>
				<span className="recharts-cartesian-grid" data-testid="plot" />
				<span className="chart-photo-marker" data-testid="marker" />
			</div>
			<button type="button">Outside</button>
		</>
	);
}

const tap = (
	element: HTMLElement,
	pointerType: string,
	at = { clientX: 100, clientY: 50 },
) => {
	fireEvent.pointerDown(element, { pointerType });
	fireEvent.pointerUp(element, { pointerType, ...at });
};

const renderProbe = () => {
	render(<Probe />);
	const plot = screen.getByTestId("plot");
	plot.getBoundingClientRect = () => new DOMRect(50, 0, 200, 100);
	return { plot, state: screen.getByTestId("state") };
};

describe("useTapTooltip", () => {
	it("keeps the tooltip open over several taps until one lands outside", () => {
		const { plot, state } = renderProbe();
		expect(state).toHaveTextContent("undefined");

		tap(plot, "touch");
		tap(plot, "touch");
		expect(state).toHaveTextContent("true");

		tap(screen.getByRole("button"), "touch");
		expect(state).toHaveTextContent("undefined");
	});

	it("closes on an axis tap and ignores photo markers", () => {
		const { plot, state } = renderProbe();
		tap(plot, "touch");
		tap(screen.getByTestId("chart"), "touch", { clientX: 10, clientY: 50 });
		expect(state).toHaveTextContent("undefined");

		tap(screen.getByTestId("marker"), "touch");
		expect(state).toHaveTextContent("undefined");
	});

	it("leaves the mouse alone", () => {
		const { plot, state } = renderProbe();
		tap(plot, "mouse");
		expect(state).toHaveTextContent("undefined");
	});
});

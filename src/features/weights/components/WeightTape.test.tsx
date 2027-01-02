import { fireEvent, render } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { WeightTape } from "./WeightTape";

const onChange = vi.fn();

function renderTape(props: { value?: number; disabled?: boolean } = {}) {
	const { container } = render(
		<WeightTape value={80.9} unit="KG" onChange={onChange} {...props} />,
	);
	return container.querySelector<HTMLElement>(
		"[data-slot=weight-tape]",
	) as HTMLElement;
}

const pointer = (clientX: number, pointerId = 1) => ({
	pointerId,
	clientX,
	button: 0,
});

describe("WeightTape", () => {
	beforeAll(() => {
		Element.prototype.setPointerCapture ??= vi.fn();
	});
	beforeEach(() => onChange.mockReset());

	it("is a hidden helper that never drags the drawer", () => {
		const tape = renderTape();
		expect(tape).toHaveAttribute("aria-hidden", "true");
		expect(tape).toHaveAttribute("data-vaul-no-drag");
		expect(tape).not.toHaveAttribute("tabindex");
	});

	it("changes the value while dragging", () => {
		const tape = renderTape();
		fireEvent.pointerDown(tape, pointer(100));
		fireEvent.pointerMove(tape, pointer(90));
		expect(onChange).toHaveBeenLastCalledWith(81);
		fireEvent.pointerMove(tape, pointer(120));
		expect(onChange).toHaveBeenLastCalledWith(80.7);
	});

	it("changes nothing on a tap or after release", () => {
		const tape = renderTape();
		fireEvent.pointerDown(tape, pointer(100));
		fireEvent.pointerMove(tape, pointer(103));
		fireEvent.pointerUp(tape, pointer(103));
		fireEvent.pointerMove(tape, pointer(200));
		expect(onChange).not.toHaveBeenCalled();
	});

	it("restores the start value when the browser takes over the gesture", () => {
		const tape = renderTape();
		fireEvent.pointerDown(tape, pointer(100));
		fireEvent.pointerMove(tape, pointer(60));
		fireEvent.pointerCancel(tape, pointer(60));
		expect(onChange).toHaveBeenLastCalledWith(80.9);
	});

	it("ignores a second finger and a disabled tape", () => {
		const tape = renderTape();
		fireEvent.pointerDown(tape, pointer(100));
		fireEvent.pointerMove(tape, pointer(0, 2));
		expect(onChange).not.toHaveBeenCalled();

		const disabled = renderTape({ disabled: true });
		fireEvent.pointerDown(disabled, pointer(100));
		fireEvent.pointerMove(disabled, pointer(0));
		expect(onChange).not.toHaveBeenCalled();
	});

	it("draws no marks outside the allowed range", () => {
		const labels = [...renderTape({ value: 20 }).querySelectorAll("text")];
		expect(labels[0]).toHaveTextContent("20");
	});
});

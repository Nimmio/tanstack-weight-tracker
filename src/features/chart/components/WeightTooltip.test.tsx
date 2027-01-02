import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WeightTooltipContent } from "./WeightTooltip";

describe("WeightTooltipContent", () => {
	it("renders the weight and note for an active point", () => {
		render(
			<WeightTooltipContent
				active
				unit="kg"
				payload={[
					{
						value: 75,
						payload: {
							date: "2026-01-01",
							weight: 75,
							weightKg: 75,
							note: "After run",
						},
					},
				]}
			/>,
		);

		expect(screen.getByText("January 1, 2026")).toBeInTheDocument();
		expect(screen.getByText("75.0 kg")).toBeInTheDocument();
		expect(screen.getByText("After run")).toBeInTheDocument();
	});

	it("does not present a filled-in weight as logged on photo-only days", () => {
		render(
			<WeightTooltipContent
				active
				unit="kg"
				payload={[
					{
						value: 75,
						payload: { date: "2026-01-02", weight: 75, hasWeight: false },
					},
				]}
			/>,
		);

		expect(screen.getByText("January 2, 2026")).toBeInTheDocument();
		expect(screen.queryByText("75.0 kg")).not.toBeInTheDocument();
	});

	it("truncates long notes to about 80 characters", () => {
		const longNote = "a".repeat(120);
		render(
			<WeightTooltipContent
				active
				unit="kg"
				payload={[
					{
						value: 75,
						payload: {
							date: "2026-01-01",
							weight: 75,
							weightKg: 75,
							note: longNote,
						},
					},
				]}
			/>,
		);

		const note = screen.getByText(/^a+…$/);
		expect(note.textContent?.length).toBeLessThanOrEqual(81);
	});

	it("shows the 7-day average using the display unit", () => {
		render(
			<WeightTooltipContent
				active
				unit="lb"
				payload={[
					{
						value: 170.1,
						payload: {
							date: "2026-01-01",
							weight: 165.3,
							avg: 170.1,
							note: null,
						},
					},
				]}
			/>,
		);

		expect(screen.getByText("165.3 lb")).toBeInTheDocument();
		expect(screen.getByText("7-day average: 170.1 lb")).toBeInTheDocument();
	});

	it("hides the average row when the average is toggled off", () => {
		render(
			<WeightTooltipContent
				active
				unit="kg"
				showAverage={false}
				payload={[
					{
						value: 75,
						payload: {
							date: "2026-01-01",
							weight: 75,
							avg: 76.5,
							note: null,
						},
					},
				]}
			/>,
		);

		expect(screen.getByText("75.0 kg")).toBeInTheDocument();
		expect(screen.queryByText(/7-day average/)).not.toBeInTheDocument();
	});

	it("uses the app font for numbers, with tabular figures", () => {
		const { container } = render(
			<WeightTooltipContent
				active
				unit="kg"
				payload={[
					{
						value: 75,
						payload: { date: "2026-01-01", weight: 75, avg: 76.5 },
					},
				]}
			/>,
		);

		expect(container.querySelector(".font-mono")).toBeNull();
		expect(screen.getByText("75.0 kg")).toHaveClass("tabular-nums");
		expect(screen.getByText("7-day average: 76.5 kg")).toHaveClass(
			"tabular-nums",
		);
	});

	it("renders nothing when inactive", () => {
		const { container } = render(
			<WeightTooltipContent active={false} unit="kg" payload={[]} />,
		);

		expect(container).toBeEmptyDOMElement();
	});
});

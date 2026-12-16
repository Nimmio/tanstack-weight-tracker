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

	it("renders nothing when inactive", () => {
		const { container } = render(
			<WeightTooltipContent active={false} unit="kg" payload={[]} />,
		);

		expect(container).toBeEmptyDOMElement();
	});
});

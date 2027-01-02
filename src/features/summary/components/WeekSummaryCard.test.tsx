import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { WeekSummaryCard } from "./WeekSummaryCard";

const entry = (date: string, weightKg: number): WeightEntryDto => ({
	id: `entry-${date}`,
	date,
	weightKg,
	note: null,
	createdAt: `${date}T00:00:00.000Z`,
	updatedAt: `${date}T00:00:00.000Z`,
});

const entries = [
	entry("2026-01-09", 77),
	entry("2026-01-10", 76),
	entry("2026-01-11", 75),
];

const goal: GoalDto = {
	id: "goal-1",
	targetWeightKg: 70,
	startWeightKg: 80,
	targetDate: null,
	type: "CUT",
	status: "ACTIVE",
	bandKg: null,
	endedAt: null,
	createdAt: "2026-01-01T00:00:00.000Z",
	updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("WeekSummaryCard", () => {
	beforeEach(() => {
		window.localStorage.clear();
	});

	it("shows the previous week summary", () => {
		render(
			<WeekSummaryCard
				entries={entries}
				goal={goal}
				unit="KG"
				today="2026-01-12"
			/>,
		);

		expect(screen.getByText("Last week")).toBeInTheDocument();
		expect(screen.getByText("From 77.0 kg to 75.0 kg")).toBeInTheDocument();
		expect(screen.getByText(/Change -2\.0 kg/)).toBeInTheDocument();
		expect(screen.getByText(/Average 76\.0 kg/)).toBeInTheDocument();
		expect(screen.getByText(/3 entries/)).toBeInTheDocument();
		expect(screen.getByText(/3 days in a row/)).toBeInTheDocument();
		expect(screen.getByText("Goal progress 50%")).toBeInTheDocument();
	});

	it("leaves out the streak when it is switched off", () => {
		render(
			<WeekSummaryCard
				entries={entries}
				goal={goal}
				unit="KG"
				today="2026-01-12"
				showStreak={false}
			/>,
		);

		expect(screen.getByText(/3 entries/)).toBeInTheDocument();
		expect(screen.queryByText(/days in a row/)).not.toBeInTheDocument();
	});

	it("converts values to pounds", () => {
		render(
			<WeekSummaryCard
				entries={entries}
				goal={null}
				unit="LB"
				today="2026-01-12"
			/>,
		);

		expect(screen.getByText("From 169.8 lb to 165.3 lb")).toBeInTheDocument();
		expect(screen.getByText(/Average 167\.6 lb/)).toBeInTheDocument();
	});

	it("hides empty weeks", () => {
		const { container } = render(
			<WeekSummaryCard
				entries={[entry("2025-01-01", 80)]}
				goal={null}
				unit="KG"
				today="2026-01-12"
			/>,
		);

		expect(container).toBeEmptyDOMElement();
	});

	it("renders nothing initially for a week already dismissed in storage", () => {
		window.localStorage.setItem("weight-tracker.week-summary.2026-01-05", "1");
		const { container } = render(
			<WeekSummaryCard
				entries={entries}
				goal={null}
				unit="KG"
				today="2026-01-12"
			/>,
		);

		expect(container).toBeEmptyDOMElement();
	});

	it("stays dismissed for that week", () => {
		const { rerender } = render(
			<WeekSummaryCard
				entries={entries}
				goal={null}
				unit="KG"
				today="2026-01-12"
			/>,
		);

		fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
		expect(screen.queryByText("Last week")).not.toBeInTheDocument();
		expect(
			window.localStorage.getItem("weight-tracker.week-summary.2026-01-05"),
		).toBe("1");

		rerender(
			<WeekSummaryCard
				entries={entries}
				goal={null}
				unit="KG"
				today="2026-01-13"
			/>,
		);
		expect(screen.queryByText("Last week")).not.toBeInTheDocument();
	});
});

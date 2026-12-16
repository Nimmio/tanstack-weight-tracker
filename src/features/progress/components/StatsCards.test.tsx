import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StatsCards } from "./StatsCards";

const entries = [
	{
		id: "entry-1",
		date: "2026-01-01",
		weightKg: 80,
		note: null,
		createdAt: "2026-01-01T00:00:00.000Z",
		updatedAt: "2026-01-01T00:00:00.000Z",
	},
	{
		id: "entry-2",
		date: "2026-01-15",
		weightKg: 75,
		note: null,
		createdAt: "2026-01-15T00:00:00.000Z",
		updatedAt: "2026-01-15T00:00:00.000Z",
	},
];

const goal = {
	id: "goal-1",
	targetWeightKg: 70,
	startWeightKg: 80,
	targetDate: "2026-06-01",
	createdAt: "2026-01-01T00:00:00.000Z",
	updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("StatsCards", () => {
	it("shows current, goal, remaining, progress, and trend", () => {
		render(
			<StatsCards
				entries={entries}
				goal={goal}
				unit="KG"
				onOpenGoal={vi.fn()}
			/>,
		);

		expect(screen.getByText("75.0")).toBeInTheDocument();
		expect(screen.getByText("70.0")).toBeInTheDocument();
		expect(screen.getByText("5.0")).toBeInTheDocument();
		expect(screen.getByText("50%")).toBeInTheDocument();
		expect(screen.getByText("-2.5 kg/week")).toBeInTheDocument();
		expect(screen.getByRole("progressbar")).toHaveAttribute(
			"aria-valuenow",
			"50",
		);
	});

	it("formats values in pounds", () => {
		render(
			<StatsCards
				entries={entries}
				goal={goal}
				unit="LB"
				onOpenGoal={vi.fn()}
			/>,
		);

		expect(screen.getByText("165.3")).toBeInTheDocument();
		expect(screen.getByText("154.3")).toBeInTheDocument();
	});

	it("handles an empty history and missing goal", () => {
		const onOpenGoal = vi.fn();
		render(
			<StatsCards entries={[]} goal={null} unit="KG" onOpenGoal={onOpenGoal} />,
		);

		expect(screen.getAllByText("Add your first weight").length).toBeGreaterThan(
			0,
		);
		expect(screen.getByText("Not set")).toBeInTheDocument();
		expect(screen.getByText("—")).toBeInTheDocument();
		expect(screen.queryByText("0%")).not.toBeInTheDocument();
		expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
		expect(
			screen.getByText("Set a goal to track progress"),
		).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Set goal" }));
		expect(onOpenGoal).toHaveBeenCalledOnce();
	});
});

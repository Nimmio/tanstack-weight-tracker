import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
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

const entry = (date: string, weightKg: number) => ({
	id: `entry-${date}`,
	date,
	weightKg,
	note: null,
	createdAt: `${date}T00:00:00.000Z`,
	updatedAt: `${date}T00:00:00.000Z`,
});

describe("StatsCards", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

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

	it("shows an estimated goal date when trending toward the goal", () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(2026, 0, 15, 12));
		const goalWithoutDate = { ...goal, targetDate: null };

		render(
			<StatsCards
				entries={[
					entry("2026-01-01", 80),
					entry("2026-01-08", 79),
					entry("2026-01-15", 78),
				]}
				goal={goalWithoutDate}
				unit="KG"
				onOpenGoal={vi.fn()}
			/>,
		);

		expect(
			screen.getByText("Estimated goal date: March 12, 2026"),
		).toBeInTheDocument();
	});

	it("hides the estimated goal date for flat or wrong-direction trends", () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(2026, 0, 15, 12));
		const flat = [
			entry("2026-01-01", 75),
			entry("2026-01-08", 75),
			entry("2026-01-15", 75),
		];
		const { rerender } = render(
			<StatsCards entries={flat} goal={goal} unit="KG" onOpenGoal={vi.fn()} />,
		);
		expect(screen.queryByText(/Estimated goal date/)).not.toBeInTheDocument();

		rerender(
			<StatsCards
				entries={[
					entry("2026-01-01", 75),
					entry("2026-01-08", 76),
					entry("2026-01-15", 77),
				]}
				goal={goal}
				unit="KG"
				onOpenGoal={vi.fn()}
			/>,
		);
		expect(screen.queryByText(/Estimated goal date/)).not.toBeInTheDocument();
	});
});

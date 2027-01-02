import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import { HeroCard } from "./HeroCard";

const entry = (date: string, weightKg: number) => ({
	id: `entry-${date}`,
	date,
	weightKg,
	note: null,
	createdAt: `${date}T00:00:00.000Z`,
	updatedAt: `${date}T00:00:00.000Z`,
});

const entries = [
	entry("2026-01-15", 75),
	entry("2026-01-08", 77.5),
	entry("2026-01-01", 80),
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
const bulk: GoalDto = { ...goal, type: "BULK", targetWeightKg: 90 };
const maintain: GoalDto = {
	...goal,
	type: "MAINTAIN",
	startWeightKg: 70,
	bandKg: 1,
};

const renderHero = (
	overrides: Partial<ComponentProps<typeof HeroCard>> = {},
) => {
	const onOpenGoal = vi.fn();
	const onMaintainWeight = vi.fn();
	const view = render(
		<HeroCard
			entries={entries}
			goal={goal}
			unit="KG"
			onOpenGoal={onOpenGoal}
			onMaintainWeight={onMaintainWeight}
			{...overrides}
		/>,
	);
	return { ...view, onOpenGoal, onMaintainWeight };
};

const ETA = /At this pace/;

describe("HeroCard", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(2026, 0, 15, 12));
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllEnvs();
	});

	it("shows weight, change, scale, distance, and estimate", () => {
		renderHero();

		expect(screen.getByText("75.0")).toBeInTheDocument();
		expect(
			screen.getByText("-2.5 kg since the previous entry"),
		).toBeInTheDocument();
		expect(screen.getByRole("img")).toBeInTheDocument();
		expect(screen.getByText("5.0 kg done, 5.0 kg to go.")).toBeInTheDocument();
		expect(
			screen.getByText("At this pace, on January 29, 2026."),
		).toBeInTheDocument();
		expect(screen.getAllByRole("button")).toHaveLength(1);
	});

	it("shows the latest 7-day average only with enough entries", () => {
		const { unmount } = renderHero();
		expect(screen.queryByText(/7-day average/)).not.toBeInTheDocument();
		unmount();

		renderHero({
			entries: [
				entry("2026-01-15", 75),
				entry("2026-01-14", 76),
				entry("2026-01-13", 77),
			],
		});
		expect(screen.getByText("7-day average 76.0 kg")).toBeInTheDocument();
	});

	it("dates the weight once the last entry is older than seven days", () => {
		vi.setSystemTime(new Date(2026, 0, 22, 12));
		const { unmount } = renderHero();
		expect(screen.queryByText(/As of/)).not.toBeInTheDocument();
		unmount();

		vi.setSystemTime(new Date(2026, 0, 23, 12));
		renderHero();
		expect(screen.getByText("As of Jan 15, 2026")).toBeInTheDocument();
	});

	it("uses pounds that add up with the displayed weights", () => {
		renderHero({ unit: "LB" });
		expect(screen.getByText("165.3")).toBeInTheDocument();
		expect(
			screen.getByText("11.1 lb done, 11.0 lb to go."),
		).toBeInTheDocument();
	});

	it("falls back to the oldest entry when the start is missing", () => {
		renderHero({ goal: { ...goal, startWeightKg: null } });
		expect(screen.getByText("5.0 kg done, 5.0 kg to go.")).toBeInTheDocument();
	});

	it("names only the distance left when the start equals the goal", () => {
		renderHero({ goal: { ...goal, startWeightKg: 70 } });
		expect(screen.getByText("5.0 kg to go.")).toBeInTheDocument();
	});

	it("says how far the weight is behind the start", () => {
		const { unmount } = renderHero({ entries: [entry("2026-01-15", 80.8)] });
		expect(
			screen.getByText("0.8 kg above your starting weight, 10.8 kg to go."),
		).toBeInTheDocument();
		unmount();

		renderHero({ goal: bulk, entries: [entry("2026-01-15", 79)] });
		expect(
			screen.getByText("1.0 kg below your starting weight, 11.0 kg to go."),
		).toBeInTheDocument();
	});

	it.each([70, 69])("offers the next goal once reached (%i kg)", (weight) => {
		const { onOpenGoal, onMaintainWeight } = renderHero({
			entries: [entry("2026-01-15", weight)],
		});

		expect(screen.getByText("Goal reached 🎉")).toBeInTheDocument();
		expect(screen.queryByText(ETA)).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Set a new goal" }));
		expect(onOpenGoal).toHaveBeenCalledWith(true);
		fireEvent.click(
			screen.getByRole("button", { name: "Maintain current weight" }),
		);
		expect(onMaintainWeight).toHaveBeenCalledWith(weight);
	});

	it("disables maintain while the goal is saving", () => {
		renderHero({ entries: [entry("2026-01-15", 70)], maintaining: true });
		expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
	});

	it.each([
		[70.5, "Within target band"],
		[71.4, "0.4 kg above your target band."],
		[68.5, "0.5 kg below your target band."],
	])("describes %f kg against the target band", (weight, text) => {
		renderHero({ goal: maintain, entries: [entry("2026-01-15", weight)] });
		expect(screen.getByText(text)).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: /new goal|Maintain/ }),
		).not.toBeInTheDocument();
	});

	it("never estimates a date when maintaining", () => {
		renderHero({ goal: maintain });
		expect(screen.queryByText(ETA)).not.toBeInTheDocument();
	});

	it("gives no date for an estimate more than a year away", () => {
		renderHero({
			entries: [
				entry("2026-01-01", 80),
				entry("2026-01-08", 79.9),
				entry("2026-01-15", 79.8),
			],
		});
		expect(
			screen.getByText("At this pace, it will take more than a year."),
		).toBeInTheDocument();
	});

	it.each([
		["flat", 75, 75],
		["wrong direction", 76, 77],
		["rounds to zero", 74.98, 74.96],
	])("gives no estimate for a trend that is %s", (_, second, third) => {
		renderHero({
			entries: [
				entry("2026-01-01", 75),
				entry("2026-01-08", second),
				entry("2026-01-15", third),
			],
		});
		expect(screen.queryByText(ETA)).not.toBeInTheDocument();
	});

	it("drops the estimate after a long break but keeps the distance", () => {
		vi.setSystemTime(new Date(2026, 6, 1, 12));
		renderHero();
		expect(screen.queryByText(ETA)).not.toBeInTheDocument();
		expect(screen.getByText("5.0 kg done, 5.0 kg to go.")).toBeInTheDocument();
	});

	it("counts calendar days to the target across the autumn clock change", () => {
		vi.stubEnv("TZ", "Europe/Berlin");
		vi.setSystemTime(new Date(2026, 9, 24, 12));
		renderHero({ goal: { ...goal, targetDate: "2026-10-26" } });
		expect(
			screen.getByText("Goal by October 26, 2026. 2 days left."),
		).toBeInTheDocument();
	});

	it("prompts for a goal when none is set", () => {
		const { onOpenGoal } = renderHero({ goal: null });
		expect(screen.queryByRole("img")).not.toBeInTheDocument();
		expect(
			screen.getByText("Set a goal to track progress"),
		).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Set goal" }));
		expect(onOpenGoal).toHaveBeenCalledOnce();
	});

	it.each([
		["loading", /Loading/],
		["error", /Unavailable/],
	] as const)(
		"never prompts for a goal while its state is %s",
		(goalStatus, text) => {
			renderHero({ goal: null, goalStatus });
			expect(screen.getByText(text)).toBeInTheDocument();
			expect(screen.queryByRole("img")).not.toBeInTheDocument();
			expect(screen.queryByRole("button")).not.toBeInTheDocument();
		},
	);

	it.each([
		["under way", 75],
		["reached", 69],
	])("edits the goal from the card while it is %s", (_, weight) => {
		const { onOpenGoal } = renderHero({
			entries: [entry("2026-01-15", weight)],
		});

		fireEvent.click(screen.getByRole("button", { name: "Edit goal" }));
		expect(onOpenGoal).toHaveBeenCalledExactlyOnceWith();
		expect(
			screen.queryByRole("button", { name: "Set goal" }),
		).not.toBeInTheDocument();
	});

	it("offers only to set a goal when none is set", () => {
		renderHero({ goal: null });
		expect(screen.getAllByRole("button")).toHaveLength(1);
		expect(
			screen.queryByRole("button", { name: "Edit goal" }),
		).not.toBeInTheDocument();
	});

	it("handles an empty history", () => {
		renderHero({ entries: [], goal: null });
		expect(screen.getByText("Add your first weight")).toBeInTheDocument();
	});
});

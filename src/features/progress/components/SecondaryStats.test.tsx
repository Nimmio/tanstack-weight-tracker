import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import { m } from "#/paraglide/messages";
import { SecondaryStats } from "./SecondaryStats";

const entry = (date: string, weightKg: number) => ({
	id: `entry-${date}`,
	date,
	weightKg,
	note: null,
	createdAt: `${date}T00:00:00.000Z`,
	updatedAt: `${date}T00:00:00.000Z`,
});

const weekly = (...weights: [number, number, number]) => [
	entry("2026-01-01", weights[0]),
	entry("2026-01-08", weights[1]),
	entry("2026-01-15", weights[2]),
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

const renderStats = (
	overrides: Partial<ComponentProps<typeof SecondaryStats>> = {},
) =>
	render(
		<SecondaryStats
			entries={weekly(80, 77.5, 75)}
			goal={goal}
			unit="KG"
			{...overrides}
		/>,
	);

const cardOf = (label: string) =>
	screen.getByText(label).closest('[data-slot="card"]');

describe("SecondaryStats", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(2026, 0, 15, 12));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("shows the trend with its unit apart from the value", () => {
		renderStats();
		expect(screen.getByText("-2.5")).toBeInTheDocument();
		expect(screen.getByText("kg/week")).toBeInTheDocument();
		expect(screen.getByText(m.on_track())).toBeInTheDocument();
	});

	it("needs three entries for a trend", () => {
		renderStats({
			entries: [entry("2026-01-01", 80), entry("2026-01-15", 75)],
		});
		expect(screen.getByText("Not enough data")).toBeInTheDocument();
		expect(screen.queryByText("kg/week")).not.toBeInTheDocument();
	});

	it("uses the local calendar day for the trend window", () => {
		// The oldest entry is exactly 28 days old until local midnight.
		vi.setSystemTime(new Date(2026, 0, 29, 23, 59));
		const { unmount } = renderStats();
		expect(screen.getByText("-2.5")).toBeInTheDocument();
		unmount();

		vi.setSystemTime(new Date(2026, 0, 30, 0, 1));
		renderStats();
		expect(screen.getByText("Not enough data")).toBeInTheDocument();
		expect(screen.queryByText(m.on_track())).not.toBeInTheDocument();
	});

	it.each([75, 75.02, 74.98])(
		"shows a flat trend as stable (%f kg)",
		(second) => {
			const { container } = renderStats({
				entries: weekly(75, second, 2 * second - 75),
			});
			expect(screen.getByText("Stable")).toBeInTheDocument();
			expect(container.querySelector(".lucide-minus")).toBeInTheDocument();
			expect(screen.queryByText("kg/week")).not.toBeInTheDocument();
			expect(screen.queryByText(m.on_track())).not.toBeInTheDocument();
			expect(screen.queryByText(m.off_track())).not.toBeInTheDocument();
		},
	);

	it("warns when an open goal moves away but not once it is passed", () => {
		const { unmount } = renderStats({
			goal: { ...goal, type: "BULK", targetWeightKg: 90 },
		});
		expect(screen.getByText(m.off_track())).toBeInTheDocument();
		unmount();

		renderStats({ goal: { ...goal, targetWeightKg: 76 } });
		expect(screen.queryByText(m.off_track())).not.toBeInTheDocument();
	});

	it("agrees with the weight card that a remainder of 0.0 is reached", () => {
		renderStats({ goal: { ...goal, targetWeightKg: 74.96 } });
		expect(screen.queryByText(m.on_track())).not.toBeInTheDocument();
		expect(screen.queryByText(m.off_track())).not.toBeInTheDocument();
	});

	it("does not judge the trend of a maintain goal", () => {
		renderStats({ goal: { ...goal, type: "MAINTAIN", bandKg: 1 } });
		expect(screen.queryByText(m.on_track())).not.toBeInTheDocument();
		expect(screen.queryByText(m.off_track())).not.toBeInTheDocument();
	});

	it("shows streak and weekly consistency", () => {
		renderStats({
			entries: [entry("2026-01-14", 80), entry("2026-01-15", 79)],
		});
		expect(screen.getByText("2 days")).toBeInTheDocument();
		expect(screen.getByText("2 of 7 days logged")).toBeInTheDocument();
	});

	it("uses kind wording when there is no active streak", () => {
		renderStats({
			entries: [entry("2026-01-01", 80), entry("2026-01-02", 79)],
		});
		expect(screen.getByText(m.streak_fresh_start())).toBeInTheDocument();
	});

	it("hides the streak for new users", () => {
		renderStats({ entries: [entry("2026-01-15", 70)] });
		expect(screen.queryByText("Streak")).not.toBeInTheDocument();
	});

	it("puts BMI on its own row below trend and streak", () => {
		renderStats({ heightCm: 175 });
		expect(screen.getByText("24.5")).toBeInTheDocument();
		expect(
			screen.getByText("Normal range · BMI is only an estimate."),
		).toBeInTheDocument();
		expect(cardOf("BMI")).toHaveClass("col-span-2");
		expect(cardOf("Weekly trend")).not.toHaveClass("col-span-2");
	});

	it("leaves no hole when streak, BMI, or both are hidden", () => {
		const { unmount } = renderStats({ heightCm: 175, showStreak: false });
		expect(screen.queryByText("Streak")).not.toBeInTheDocument();
		expect(cardOf("BMI")).not.toHaveClass("col-span-2");
		unmount();

		const second = renderStats();
		expect(screen.queryByText("BMI")).not.toBeInTheDocument();
		expect(cardOf("Weekly trend")).not.toHaveClass("col-span-2");
		second.unmount();

		renderStats({ showStreak: false });
		expect(cardOf("Weekly trend")).toHaveClass("col-span-2");
	});
});

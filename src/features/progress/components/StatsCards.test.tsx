import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { m } from "#/paraglide/messages";
import { overwriteGetLocale } from "#/paraglide/runtime";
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
		id: "entry-mid",
		date: "2026-01-08",
		weightKg: 77.5,
		note: null,
		createdAt: "2026-01-08T00:00:00.000Z",
		updatedAt: "2026-01-08T00:00:00.000Z",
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

const goal: GoalDto = {
	id: "goal-1",
	targetWeightKg: 70,
	startWeightKg: 80,
	targetDate: "2026-06-01",
	type: "CUT",
	status: "ACTIVE",
	bandKg: null,
	endedAt: null,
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

const renderStats = (
	overrides: {
		entries?: WeightEntryDto[];
		goal?: GoalDto | null;
		goalStatus?: "ready" | "loading" | "error";
		unit?: "KG" | "LB";
		maintaining?: boolean;
		heightCm?: number | null;
		showStreak?: boolean;
	} = {},
) => {
	const onOpenGoal = vi.fn();
	const onMaintainWeight = vi.fn();
	render(
		<StatsCards
			entries={overrides.entries ?? entries}
			goal={overrides.goal === undefined ? goal : overrides.goal}
			goalStatus={overrides.goalStatus}
			unit={overrides.unit ?? "KG"}
			onOpenGoal={onOpenGoal}
			onMaintainWeight={onMaintainWeight}
			maintaining={overrides.maintaining}
			heightCm={overrides.heightCm}
			showStreak={overrides.showStreak}
		/>,
	);
	return { onOpenGoal, onMaintainWeight };
};

describe("StatsCards", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(2026, 0, 15, 12));
	});

	afterEach(() => {
		vi.useRealTimers();
		overwriteGetLocale(() => "en");
	});

	it("shows current, goal, remaining, progress, and trend", () => {
		renderStats();

		expect(screen.getByText("75.0")).toBeInTheDocument();
		expect(screen.getByText("70.0")).toBeInTheDocument();
		expect(screen.getByText("5.0")).toBeInTheDocument();
		expect(screen.getByText("50%")).toBeInTheDocument();
		expect(screen.getByText("Start 80.0 kg")).toBeInTheDocument();
		expect(screen.getByText("Target 70.0 kg")).toBeInTheDocument();
		expect(screen.getByText("-2.5 kg/week")).toBeInTheDocument();
		expect(screen.getByRole("progressbar")).toHaveAttribute(
			"aria-valuenow",
			"50",
		);
		expect(screen.queryByText("Goal reached 🎉")).not.toBeInTheDocument();
	});

	it("shows not enough data with fewer than three entries", () => {
		renderStats({
			entries: [entry("2026-01-01", 80), entry("2026-01-15", 75)],
		});

		expect(screen.getByText("Not enough data")).toBeInTheDocument();
	});

	it("drops the trend and estimate after a long break but keeps the totals", () => {
		vi.setSystemTime(new Date(2026, 6, 1, 12));
		renderStats();

		expect(screen.getByText("Not enough data")).toBeInTheDocument();
		expect(screen.queryByText(/kg\/week/)).not.toBeInTheDocument();
		expect(screen.queryByText(/Estimated goal date/)).not.toBeInTheDocument();
		expect(screen.queryByText(m.on_track())).not.toBeInTheDocument();
		expect(screen.getByText("75.0")).toBeInTheDocument();
		expect(screen.getByText("5.0")).toBeInTheDocument();
		expect(screen.getByText("50%")).toBeInTheDocument();
	});

	it("uses the local calendar day for the trend window", () => {
		// The oldest entry is exactly 28 days old until local midnight.
		vi.setSystemTime(new Date(2026, 0, 29, 23, 59));
		const { unmount } = render(
			<StatsCards
				entries={entries}
				goal={goal}
				unit="KG"
				onOpenGoal={vi.fn()}
				onMaintainWeight={vi.fn()}
			/>,
		);
		expect(screen.getByText("-2.5 kg/week")).toBeInTheDocument();
		unmount();

		vi.setSystemTime(new Date(2026, 0, 30, 0, 1));
		renderStats();
		expect(screen.getByText("Not enough data")).toBeInTheDocument();
	});

	it("formats values in pounds", () => {
		renderStats({ unit: "LB" });

		expect(screen.getByText("165.3")).toBeInTheDocument();
		expect(screen.getByText("154.3")).toBeInTheDocument();
	});

	it("handles an empty history and missing goal", () => {
		const { onOpenGoal } = renderStats({ entries: [], goal: null });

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
		const goalWithoutDate = { ...goal, targetDate: null };

		renderStats({
			entries: [
				entry("2026-01-01", 80),
				entry("2026-01-08", 79),
				entry("2026-01-15", 78),
			],
			goal: goalWithoutDate,
		});

		expect(
			screen.getByText("Estimated goal date: March 12, 2026"),
		).toBeInTheDocument();
	});

	it("hides the estimated goal date for flat or wrong-direction trends", () => {
		const flat = [
			entry("2026-01-01", 75),
			entry("2026-01-08", 75),
			entry("2026-01-15", 75),
		];
		const { rerender } = render(
			<StatsCards
				entries={flat}
				goal={goal}
				unit="KG"
				onOpenGoal={vi.fn()}
				onMaintainWeight={vi.fn()}
			/>,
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
				onMaintainWeight={vi.fn()}
			/>,
		);
		expect(screen.queryByText(/Estimated goal date/)).not.toBeInTheDocument();
	});

	it("shows stable with a minus icon when the trend is flat", () => {
		const flat = [
			entry("2026-01-01", 75),
			entry("2026-01-08", 75),
			entry("2026-01-15", 75),
		];
		const { container } = render(
			<StatsCards
				entries={flat}
				goal={goal}
				unit="KG"
				onOpenGoal={vi.fn()}
				onMaintainWeight={vi.fn()}
			/>,
		);

		expect(screen.getByText("Stable")).toBeInTheDocument();
		expect(container.querySelector(".lucide-minus")).toBeInTheDocument();
		expect(screen.queryByText("On track")).not.toBeInTheDocument();
		expect(
			screen.queryByText("Moving away from your goal"),
		).not.toBeInTheDocument();
	});

	it("formats the progress percentage with the active locale", () => {
		overwriteGetLocale(() => "de");

		renderStats();

		const expected = new Intl.NumberFormat("de", {
			style: "percent",
			maximumFractionDigits: 0,
		})
			.format(0.5)
			.replace(/\u00a0/g, " ");
		expect(screen.getByText(expected)).toBeInTheDocument();
	});

	it("shows goal reached actions", () => {
		const { onOpenGoal, onMaintainWeight } = renderStats({
			entries: [entry("2026-01-15", 70)],
		});

		expect(screen.getByText("Goal reached 🎉")).toBeInTheDocument();
		expect(document.querySelector(".lucide-check")).toBeInTheDocument();
		expect(screen.queryByText(/Estimated goal date/)).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Set a new goal" }));
		expect(onOpenGoal).toHaveBeenCalledOnce();
		fireEvent.click(
			screen.getByRole("button", { name: "Maintain current weight" }),
		);
		expect(onMaintainWeight).toHaveBeenCalledWith(70);
	});

	it("stays calm inside the target band of a maintain goal", () => {
		renderStats({
			entries: [entry("2026-01-15", 70.5)],
			goal: {
				...goal,
				type: "MAINTAIN",
				startWeightKg: 70,
				targetDate: null,
				bandKg: 1,
			},
		});

		expect(screen.getByText("Within target band")).toBeInTheDocument();
		expect(screen.queryByText("Goal reached 🎉")).not.toBeInTheDocument();
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});

	it("disables maintain while the goal is saving", () => {
		renderStats({
			entries: [entry("2026-01-15", 70)],
			maintaining: true,
		});

		expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
	});

	it("shows current streak and weekly consistency", () => {
		renderStats({
			entries: [entry("2026-01-14", 80), entry("2026-01-15", 79)],
		});

		expect(screen.getByText("Streak")).toBeInTheDocument();
		expect(screen.getByText("2 days")).toBeInTheDocument();
		expect(screen.getByText("2 of 7 days logged")).toBeInTheDocument();
	});

	it("hides the streak card when switched off", () => {
		renderStats({
			entries: [entry("2026-01-14", 80), entry("2026-01-15", 79)],
			showStreak: false,
		});

		expect(screen.queryByText("Streak")).not.toBeInTheDocument();
	});

	it("hides the streak card for new users", () => {
		renderStats({ entries: [entry("2026-01-15", 70)] });

		expect(screen.queryByText("Streak")).not.toBeInTheDocument();
	});

	it("uses kind wording when there is no active streak", () => {
		renderStats({
			entries: [entry("2026-01-01", 80), entry("2026-01-02", 79)],
		});

		expect(screen.getByText(m.streak_fresh_start())).toBeInTheDocument();
		expect(
			screen.queryByText(m.streak_days({ count: 0 })),
		).not.toBeInTheDocument();
	});

	it("shows BMI only when a height is set", () => {
		renderStats({ heightCm: 175 });

		expect(screen.getByText("BMI")).toBeInTheDocument();
		expect(screen.getByText("24.5")).toBeInTheDocument();
		expect(
			screen.getByText("Normal range · BMI is only an estimate."),
		).toBeInTheDocument();
	});

	it("hides BMI when height is not set", () => {
		renderStats();

		expect(screen.queryByText("BMI")).not.toBeInTheDocument();
	});

	it("counts calendar days across the autumn clock change", () => {
		const originalTimeZone = process.env.TZ;
		process.env.TZ = "Europe/Berlin";
		try {
			vi.useFakeTimers();
			vi.setSystemTime(new Date(2026, 9, 24, 12));

			renderStats({ goal: { ...goal, targetDate: "2026-10-26" } });

			expect(
				screen.getByText(/by October 26, 2026 · 2 days left/),
			).toBeInTheDocument();
		} finally {
			if (originalTimeZone === undefined) {
				delete process.env.TZ;
			} else {
				process.env.TZ = originalTimeZone;
			}
		}
	});

	it("does not call the trend off track once a goal is passed", () => {
		const { unmount } = render(
			<StatsCards
				entries={entries}
				goal={{ ...goal, targetWeightKg: 76 }}
				unit="KG"
				onOpenGoal={vi.fn()}
				onMaintainWeight={vi.fn()}
			/>,
		);
		expect(screen.getByText("-2.5 kg/week")).toBeInTheDocument();
		expect(screen.queryByText(m.off_track())).not.toBeInTheDocument();
		unmount();

		renderStats({
			entries: [
				entry("2026-01-01", 70),
				entry("2026-01-08", 72),
				entry("2026-01-15", 74),
			],
			goal: { ...goal, type: "BULK", startWeightKg: 70, targetWeightKg: 73 },
		});
		expect(screen.getByText("+2.0 kg/week")).toBeInTheDocument();
		expect(screen.queryByText(m.off_track())).not.toBeInTheDocument();
	});

	it("still warns when an open goal moves away", () => {
		renderStats({ goal: { ...goal, type: "BULK", targetWeightKg: 90 } });

		expect(screen.getByText(m.off_track())).toBeInTheDocument();
	});

	it.each([
		1, -1,
	])("shows a trend that rounds to zero as stable (%i)", (sign) => {
		renderStats({
			entries: [
				entry("2026-01-01", 75),
				entry("2026-01-08", 75 + sign * 0.02),
				entry("2026-01-15", 75 + sign * 0.04),
			],
		});

		expect(screen.getByText("Stable")).toBeInTheDocument();
		expect(screen.queryByText(/0\.0 kg\/week/)).not.toBeInTheDocument();
		expect(screen.queryByText(m.on_track())).not.toBeInTheDocument();
		expect(screen.queryByText(m.off_track())).not.toBeInTheDocument();
		expect(screen.queryByText(/Estimated goal date/)).not.toBeInTheDocument();
	});

	it.each([
		["loading", "Loading..."],
		["error", "Unavailable"],
	] as const)("never prompts for a goal while its state is %s", (goalStatus, text) => {
		renderStats({ goal: null, goalStatus });

		expect(screen.getAllByText(text)).toHaveLength(2);
		expect(screen.queryByText("Not set")).not.toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Set goal" }),
		).not.toBeInTheDocument();
	});
});

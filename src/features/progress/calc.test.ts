import { describe, expect, it } from "vitest";
import {
	currentWeight,
	estimatedGoalDate,
	isGoalReached,
	percentComplete,
	remainingKg,
	weeklyTrend,
} from "./calc";

const losingGoal = { targetWeightKg: 70, startWeightKg: 80 };
const gainingGoal = { targetWeightKg: 80, startWeightKg: 60 };

describe("currentWeight", () => {
	it("returns null without entries", () => {
		expect(currentWeight([])).toBeNull();
	});

	it("returns the newest weight regardless of input order", () => {
		expect(
			currentWeight([
				{ date: "2026-01-03", weightKg: 71 },
				{ date: "2026-01-01", weightKg: 73 },
				{ date: "2026-01-02", weightKg: 72 },
			]),
		).toBe(71);
	});
});

describe("remainingKg", () => {
	it("measures a weight-loss goal", () => {
		expect(remainingKg(75, losingGoal)).toBe(5);
	});

	it("returns zero when the goal is reached or passed", () => {
		expect(remainingKg(70, losingGoal)).toBe(0);
		expect(remainingKg(68, losingGoal)).toBe(0);
	});

	it("measures a weight-gain goal", () => {
		expect(remainingKg(75, gainingGoal)).toBe(5);
		expect(remainingKg(81, gainingGoal)).toBe(0);
	});
});

describe("isGoalReached", () => {
	it("is true when a weight-loss goal is reached or passed", () => {
		expect(isGoalReached(70, losingGoal)).toBe(true);
		expect(isGoalReached(68, losingGoal)).toBe(true);
	});

	it("is true when a weight-gain goal is reached or passed", () => {
		expect(isGoalReached(80, gainingGoal)).toBe(true);
		expect(isGoalReached(82, gainingGoal)).toBe(true);
	});

	it("is false when a goal is not reached", () => {
		expect(isGoalReached(75, losingGoal)).toBe(false);
		expect(isGoalReached(70, gainingGoal)).toBe(false);
	});

	it("is true when the target equals the current weight", () => {
		expect(isGoalReached(70, { targetWeightKg: 70, startWeightKg: 70 })).toBe(
			true,
		);
	});
});

describe("percentComplete", () => {
	it("tracks a weight-loss goal", () => {
		expect(percentComplete(75, losingGoal)).toBe(50);
		expect(percentComplete(65, losingGoal)).toBe(100);
	});

	it("tracks a weight-gain goal", () => {
		expect(percentComplete(70, gainingGoal)).toBe(50);
		expect(percentComplete(65, gainingGoal)).toBe(25);
	});

	it("never goes below zero when moving away from the goal", () => {
		expect(percentComplete(82, losingGoal)).toBe(0);
		expect(percentComplete(58, gainingGoal)).toBe(0);
	});

	it("handles a missing or equal start weight", () => {
		expect(percentComplete(70, { targetWeightKg: 70 })).toBe(100);
		expect(percentComplete(72, { targetWeightKg: 70 })).toBe(0);
		expect(percentComplete(70, { targetWeightKg: 70, startWeightKg: 70 })).toBe(
			100,
		);
	});
});

describe("weeklyTrend", () => {
	it("returns null with fewer than two points", () => {
		expect(weeklyTrend([])).toBeNull();
		expect(weeklyTrend([{ date: "2026-01-01", weightKg: 80 }])).toBeNull();
	});

	it("calculates loss per week", () => {
		expect(
			weeklyTrend([
				{ date: "2026-01-01", weightKg: 80 },
				{ date: "2026-01-15", weightKg: 78 },
			]),
		).toBeCloseTo(-1, 10);
	});

	it("calculates gain per week", () => {
		expect(
			weeklyTrend([
				{ date: "2026-01-01", weightKg: 60 },
				{ date: "2026-01-08", weightKg: 62 },
			]),
		).toBeCloseTo(2, 10);
	});
});

describe("estimatedGoalDate", () => {
	const today = "2026-01-01";

	it("projects a weight-loss target", () => {
		expect(
			estimatedGoalDate(
				[
					{ date: "2026-01-01", weightKg: 80 },
					{ date: "2026-01-15", weightKg: 78 },
				],
				{ targetWeightKg: 70 },
				today,
			),
		).toBe("2026-02-26");
	});

	it("projects a weight-gain target", () => {
		expect(
			estimatedGoalDate(
				[
					{ date: "2026-01-01", weightKg: 60 },
					{ date: "2026-01-08", weightKg: 62 },
				],
				{ targetWeightKg: 70 },
				today,
			),
		).toBe("2026-01-29");
	});

	it("returns null when the goal is reached", () => {
		expect(
			estimatedGoalDate(
				[
					{ date: "2026-01-01", weightKg: 72 },
					{ date: "2026-01-08", weightKg: 70 },
				],
				{ targetWeightKg: 70 },
				today,
			),
		).toBeNull();
	});

	it("returns null when the trend moves away from the goal", () => {
		expect(
			estimatedGoalDate(
				[
					{ date: "2026-01-01", weightKg: 70 },
					{ date: "2026-01-08", weightKg: 72 },
				],
				{ targetWeightKg: 65 },
				today,
			),
		).toBeNull();
	});

	it("returns null without entries or a trend", () => {
		expect(estimatedGoalDate([], { targetWeightKg: 70 }, today)).toBeNull();
		expect(
			estimatedGoalDate(
				[{ date: "2026-01-01", weightKg: 80 }],
				{ targetWeightKg: 70 },
				today,
			),
		).toBeNull();
	});
});

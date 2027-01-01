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

	it("uses a target band for maintain goals", () => {
		const maintain = {
			targetWeightKg: 75,
			type: "MAINTAIN" as const,
			bandKg: 1,
		};
		expect(remainingKg(75, maintain)).toBe(0);
		expect(remainingKg(76, maintain)).toBe(0);
		expect(remainingKg(73.5, maintain)).toBe(0.5);
		expect(remainingKg(77.5, maintain)).toBe(1.5);
		expect(isGoalReached(74, maintain)).toBe(true);
		expect(isGoalReached(73, maintain)).toBe(false);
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

describe("percentComplete and isGoalReached", () => {
	const maintain = {
		targetWeightKg: 75,
		startWeightKg: 80,
		type: "MAINTAIN" as const,
		bandKg: 1,
	};

	it("counts the whole maintain band as complete", () => {
		expect(percentComplete(76, maintain)).toBe(100);
		expect(percentComplete(74, maintain)).toBe(100);
		expect(percentComplete(78, maintain)).toBe(50);
		expect(percentComplete(73, maintain)).toBe(75);
	});

	it("handles a maintain goal that starts on target", () => {
		const onTarget = { ...maintain, startWeightKg: 75 };
		expect(percentComplete(75.5, onTarget)).toBe(100);
		expect(percentComplete(77, onTarget)).toBe(0);
	});

	it("uses the goal type when start and target are equal or start is missing", () => {
		for (const startWeightKg of [70, null]) {
			const bulk = { targetWeightKg: 70, startWeightKg, type: "BULK" as const };
			expect(isGoalReached(65, bulk)).toBe(false);
			expect(percentComplete(65, bulk)).toBe(0);
			expect(isGoalReached(71, bulk)).toBe(true);
		}
	});

	it("reports 100 percent exactly when the goal is reached", () => {
		const goals = [
			losingGoal,
			gainingGoal,
			maintain,
			{ targetWeightKg: 70, startWeightKg: 70 },
			{ targetWeightKg: 70 },
			{ targetWeightKg: 70, type: "BULK" as const },
		];
		for (const goal of goals) {
			for (let weight = 55; weight <= 90; weight += 0.5) {
				expect(percentComplete(weight, goal) === 100).toBe(
					isGoalReached(weight, goal),
				);
			}
		}
	});
});

describe("weeklyTrend", () => {
	const today = "2026-01-15";

	it("returns null with fewer than three points", () => {
		expect(weeklyTrend([], today)).toBeNull();
		expect(
			weeklyTrend([{ date: "2026-01-01", weightKg: 80 }], today),
		).toBeNull();
		expect(
			weeklyTrend(
				[
					{ date: "2026-01-01", weightKg: 80 },
					{ date: "2026-01-02", weightKg: 79.5 },
				],
				today,
			),
		).toBeNull();
	});

	it("returns null with only two points over a long span", () => {
		expect(
			weeklyTrend(
				[
					{ date: "2026-01-01", weightKg: 80 },
					{ date: "2026-01-15", weightKg: 78 },
				],
				today,
			),
		).toBeNull();
	});

	it("returns null when the points span less than seven days", () => {
		expect(
			weeklyTrend(
				[
					{ date: "2026-01-01", weightKg: 80 },
					{ date: "2026-01-03", weightKg: 79.5 },
					{ date: "2026-01-06", weightKg: 79 },
				],
				today,
			),
		).toBeNull();
	});

	it("returns null when all points share one day", () => {
		expect(
			weeklyTrend(
				[
					{ date: "2026-01-01", weightKg: 80 },
					{ date: "2026-01-01", weightKg: 79.5 },
					{ date: "2026-01-01", weightKg: 79 },
				],
				today,
			),
		).toBeNull();
	});

	it("calculates loss per week", () => {
		expect(
			weeklyTrend(
				[
					{ date: "2026-01-01", weightKg: 80 },
					{ date: "2026-01-08", weightKg: 79 },
					{ date: "2026-01-15", weightKg: 78 },
				],
				today,
			),
		).toBeCloseTo(-1, 10);
	});

	it("calculates gain per week", () => {
		expect(
			weeklyTrend(
				[
					{ date: "2026-01-01", weightKg: 60 },
					{ date: "2026-01-08", weightKg: 62 },
					{ date: "2026-01-15", weightKg: 64 },
				],
				today,
			),
		).toBeCloseTo(2, 10);
	});

	it("stays close to the true slope with one outlier", () => {
		const points = Array.from({ length: 29 }, (_, day) => ({
			date: `2026-01-${String(day + 1).padStart(2, "0")}`,
			weightKg: 80 - 0.1 * day,
		}));
		// A single water-weight spike on the last day flips the old
		// last-minus-first estimate to a gain.
		points[28] = { ...points[28], weightKg: 81 };

		const trend = weeklyTrend(points, "2026-01-29");
		expect(trend).not.toBeNull();
		expect(trend).toBeLessThan(0);
		expect(trend).toBeGreaterThan(-0.8);
		expect(trend).toBeLessThan(-0.4);
	});

	describe("window ending today", () => {
		const points = [
			{ date: "2026-01-01", weightKg: 80 },
			{ date: "2026-01-08", weightKg: 79 },
			{ date: "2026-01-15", weightKg: 78 },
		];

		it("includes an entry exactly 28 days old and drops it a day later", () => {
			expect(weeklyTrend(points, "2026-01-29")).toBeCloseTo(-1, 10);
			expect(weeklyTrend(points, "2026-01-30")).toBeNull();
		});

		it("returns null after a long break", () => {
			expect(weeklyTrend(points, "2026-07-01")).toBeNull();
		});

		it("returns null while too few entries follow a long break", () => {
			expect(
				weeklyTrend(
					[
						...points,
						{ date: "2026-06-20", weightKg: 84 },
						{ date: "2026-07-01", weightKg: 83 },
					],
					"2026-07-01",
				),
			).toBeNull();
		});

		it("ignores entries from before the break", () => {
			expect(
				weeklyTrend(
					[
						...points,
						{ date: "2026-06-17", weightKg: 82 },
						{ date: "2026-06-24", weightKg: 83 },
						{ date: "2026-07-01", weightKg: 84 },
					],
					"2026-07-01",
				),
			).toBeCloseTo(1, 10);
		});

		it("includes today and ignores later entries", () => {
			expect(weeklyTrend(points, "2026-01-15")).toBeCloseTo(-1, 10);
			expect(weeklyTrend(points, "2026-01-14")).toBeNull();
		});
	});
});

describe("estimatedGoalDate", () => {
	const today = "2026-01-15";

	it("projects a weight-loss target", () => {
		expect(
			estimatedGoalDate(
				[
					{ date: "2026-01-01", weightKg: 80 },
					{ date: "2026-01-08", weightKg: 79 },
					{ date: "2026-01-15", weightKg: 78 },
				],
				{ targetWeightKg: 70 },
				today,
			),
		).toBe("2026-03-12");
	});

	it("projects a weight-gain target", () => {
		expect(
			estimatedGoalDate(
				[
					{ date: "2026-01-01", weightKg: 60 },
					{ date: "2026-01-08", weightKg: 62 },
					{ date: "2026-01-15", weightKg: 64 },
				],
				{ targetWeightKg: 70 },
				today,
			),
		).toBe("2026-02-05");
	});

	it("returns null when the goal is reached", () => {
		expect(
			estimatedGoalDate(
				[
					{ date: "2026-01-01", weightKg: 74 },
					{ date: "2026-01-08", weightKg: 72 },
					{ date: "2026-01-15", weightKg: 70 },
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
					{ date: "2026-01-15", weightKg: 74 },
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

	it("returns null once a long break leaves too few recent entries", () => {
		const entries = [
			{ date: "2026-01-01", weightKg: 80 },
			{ date: "2026-01-08", weightKg: 79 },
			{ date: "2026-01-15", weightKg: 78 },
		];
		const goal = { targetWeightKg: 70 };

		expect(estimatedGoalDate(entries, goal, "2026-01-29")).toBe("2026-03-26");
		expect(estimatedGoalDate(entries, goal, "2026-01-30")).toBeNull();
		expect(estimatedGoalDate(entries, goal, "2026-07-01")).toBeNull();
	});
});

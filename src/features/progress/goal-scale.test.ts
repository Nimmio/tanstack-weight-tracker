import { describe, expect, it } from "vitest";
import type { GoalLike } from "./calc";
import { isGoalReached } from "./calc";
import { buildGoalScale, scalePercent, withStartWeight } from "./goal-scale";

const cut: GoalLike = { type: "CUT", startWeightKg: 88, targetWeightKg: 78 };
const bulk: GoalLike = { type: "BULK", startWeightKg: 70, targetWeightKg: 80 };
const maintain: GoalLike = { type: "MAINTAIN", targetWeightKg: 75, bandKg: 1 };

const majors = (model: ReturnType<typeof buildGoalScale>) =>
	model.ticks.filter((tick) => tick.major).map((tick) => tick.value);

describe("buildGoalScale", () => {
	it("runs from goal to start when losing", () => {
		const model = buildGoalScale(81.7, cut, "KG");
		expect(model).toMatchObject({
			min: 78,
			max: 88,
			current: 81.7,
			goal: 78,
			start: 88,
			covered: { from: 81.7, to: 88 },
			band: null,
		});
		expect(majors(model)).toEqual([78, 80, 82, 84, 86, 88]);
		expect(model.ticks[1].value).toBe(78.5);
	});

	it("runs from start to goal when gaining", () => {
		expect(buildGoalScale(73, bulk, "KG")).toMatchObject({
			min: 70,
			max: 80,
			covered: { from: 70, to: 73 },
		});
	});

	it("leaves out a start that equals the goal", () => {
		expect(
			buildGoalScale(81.7, { ...cut, startWeightKg: 78 }, "KG"),
		).toMatchObject({ min: 78, max: 81.7, start: null, covered: null });
	});

	it("extends to a weight behind the start without covered distance", () => {
		expect(buildGoalScale(88.8, cut, "KG")).toMatchObject({
			min: 78,
			max: 88.8,
			covered: null,
		});
		expect(buildGoalScale(69, bulk, "KG")).toMatchObject({
			min: 69,
			max: 80,
			covered: null,
		});
	});

	it("covers only up to the goal once it is passed", () => {
		expect(buildGoalScale(76, cut, "KG")).toMatchObject({
			min: 76,
			max: 88,
			covered: { from: 78, to: 88 },
		});
	});

	it("shows twice the band when maintaining and extends to the weight", () => {
		expect(buildGoalScale(75.2, maintain, "KG")).toMatchObject({
			min: 73,
			max: 77,
			start: null,
			covered: null,
			band: { from: 74, to: 76 },
		});
		expect(buildGoalScale(79, maintain, "KG")).toMatchObject({ max: 79 });
	});

	it("spans at least one unit", () => {
		const model = buildGoalScale(78, { ...cut, startWeightKg: 78 }, "KG");
		expect(model.max - model.min).toBeCloseTo(1);
		expect(scalePercent(model, 78)).toBeCloseTo(50);
		const noBand = buildGoalScale(75, { ...maintain, bandKg: 0 }, "KG");
		expect(noBand.max - noBand.min).toBeCloseTo(1);
	});

	it("keeps wide spans readable with round ticks", () => {
		const kg = buildGoalScale(100, { ...cut, startWeightKg: 118 }, "KG");
		expect(majors(kg)).toEqual([80, 90, 100, 110]);
		expect(kg.ticks[1].value - kg.ticks[0].value).toBe(2);

		const lb = buildGoalScale(100, { ...cut, startWeightKg: 118 }, "LB");
		expect(majors(lb)).toEqual([180, 200, 220, 240, 260]);
		expect(majors(lb).length).toBeLessThanOrEqual(6);
	});

	it("never goes below a tenth between ticks", () => {
		const { ticks } = buildGoalScale(78.4, { ...cut, startWeightKg: 79 }, "KG");
		expect(ticks.map((tick) => tick.value).slice(0, 3)).toEqual([
			78, 78.1, 78.2,
		]);
	});
});

describe("scalePercent", () => {
	it("stays between 0 and 100", () => {
		const model = buildGoalScale(83, cut, "KG");
		expect(scalePercent(model, 83)).toBe(50);
		expect(scalePercent(model, 10)).toBe(0);
		expect(scalePercent(model, 200)).toBe(100);
	});
});

describe("withStartWeight", () => {
	const entries = [
		{ date: "2026-01-08", weightKg: 79 },
		{ date: "2026-01-01", weightKg: 80 },
	];

	it("uses the oldest entry only when the start is missing", () => {
		expect(
			withStartWeight({ ...cut, startWeightKg: null }, entries).startWeightKg,
		).toBe(80);
		expect(withStartWeight(cut, entries).startWeightKg).toBe(88);
		expect(
			withStartWeight({ ...cut, startWeightKg: null }, []).startWeightKg,
		).toBeNull();
	});

	const open = { ...cut, startWeightKg: null, targetWeightKg: 80 };
	const history = [
		{ date: "2026-05-01", weightKg: 84 },
		{ date: "2026-03-01", weightKg: 90 },
		{ date: "2025-01-01", weightKg: 70 },
	];

	it("starts at the weight that was current when the goal was set", () => {
		const goal = withStartWeight({ ...open, createdAt: "2026-03-10" }, history);
		expect(goal.startWeightKg).toBe(90);
		expect(isGoalReached(84, goal)).toBe(false);
	});

	it("counts an entry from the day the goal was set", () => {
		expect(
			withStartWeight(
				{ ...open, createdAt: new Date(2026, 2, 1, 23, 30).toISOString() },
				history,
			).startWeightKg,
		).toBe(90);
	});

	it("uses the first entry when the goal was set before any weight", () => {
		expect(
			withStartWeight({ ...open, createdAt: "2026-02-01" }, [
				{ date: "2026-05-01", weightKg: 84 },
				{ date: "2026-03-01", weightKg: 90 },
			]).startWeightKg,
		).toBe(90);
	});

	it.each([
		["CUT", 80, 70, 90],
		["BULK", 80, 90, 70],
	] as const)("lets the type decide when a %s starts past its target", (type, targetWeightKg, startKg, currentKg) => {
		const saved: GoalLike = { type, targetWeightKg, startWeightKg: null };
		const goal = withStartWeight(saved, [
			{ date: "2025-01-01", weightKg: startKg },
		]);
		expect(goal.startWeightKg).toBeNull();
		expect(isGoalReached(currentKg, goal)).toBe(false);
	});
});

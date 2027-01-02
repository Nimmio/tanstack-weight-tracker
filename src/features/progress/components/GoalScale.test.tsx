import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { GoalLike } from "../calc";
import { buildGoalScale } from "../goal-scale";
import { GoalScale } from "./GoalScale";

const cut: GoalLike = { type: "CUT", startWeightKg: 88, targetWeightKg: 78 };

const renderScale = (
	currentKg: number,
	goal: GoalLike = cut,
	unit: "KG" | "LB" = "KG",
) =>
	render(
		<GoalScale model={buildGoalScale(currentKg, goal, unit)} unit={unit} />,
	);

const tickLabels = () =>
	screen.queryAllByTestId("scale-tick-label").map((node) => node.textContent);

const labelX = (key: string) =>
	Number.parseFloat(
		screen
			.getByTestId(`scale-label-${key}`)
			.querySelector("tspan")
			?.getAttribute("x") ?? "",
	);

describe("GoalScale", () => {
	it("names start, current weight, and goal and is not focusable", () => {
		renderScale(81.7);
		const scale = screen.getByRole("img", {
			name: "Scale: start 88.0 kg, now 81.7 kg, goal 78.0 kg.",
		});
		expect(scale).not.toHaveAttribute("tabindex");
	});

	it("shows exact goal and start values and drops tick numbers near them", () => {
		renderScale(81.7);
		expect(screen.getByTestId("scale-label-goal")).toHaveTextContent(
			"78.0Goal",
		);
		expect(screen.getByTestId("scale-label-start")).toHaveTextContent(
			"88.0Start",
		);
		expect(tickLabels()).toEqual(["80", "82", "84", "86"]);
		expect(labelX("goal")).toBeLessThan(labelX("start"));
		expect(screen.getByTestId("scale-shade")).toBeInTheDocument();
	});

	it("puts the goal on the right when gaining", () => {
		renderScale(72, { type: "BULK", startWeightKg: 70, targetWeightKg: 80 });
		expect(labelX("goal")).toBeGreaterThan(labelX("start"));
	});

	it("moves labels apart when start and goal are close", () => {
		renderScale(95, { ...cut, startWeightKg: 79 });
		expect(labelX("start") - labelX("goal")).toBeGreaterThanOrEqual(20);
		expect(labelX("goal")).toBeGreaterThanOrEqual(6);
	});

	it("leaves out the start and the shading when they say nothing", () => {
		renderScale(81.7, { ...cut, startWeightKg: 78 });
		expect(screen.queryByTestId("scale-label-start")).not.toBeInTheDocument();
		expect(screen.queryByTestId("scale-shade")).not.toBeInTheDocument();
		expect(
			screen.getByRole("img", { name: "Scale: now 81.7 kg, goal 78.0 kg." }),
		).toBeInTheDocument();
	});

	it("shades and names the target band", () => {
		renderScale(75.2, { type: "MAINTAIN", targetWeightKg: 75, bandKg: 1 });
		expect(
			screen.getByRole("img", {
				name: "Scale: now 75.2 kg, target band 74.0 kg to 76.0 kg.",
			}),
		).toBeInTheDocument();
		expect(screen.getByTestId("scale-shade")).toHaveAttribute("width", "50%");
	});
});

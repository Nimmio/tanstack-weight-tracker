import { fireEvent, render, screen } from "@testing-library/react";
import { cloneElement, type ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { buildSeries } from "../buildSeries";
import {
	fillNearestWeight,
	filterByRange,
	getYAxisDomain,
	WeightChart,
} from "./WeightChart";

vi.mock("recharts", async () => {
	const actual = await vi.importActual<typeof import("recharts")>("recharts");
	return {
		...actual,
		ResponsiveContainer: ({ children }: { children: ReactElement }) =>
			cloneElement(children as ReactElement<Record<string, unknown>>, {
				width: 400,
				height: 220,
			}),
	};
});

const series = buildSeries(
	[
		{ date: "2025-01-01", weightKg: 80 },
		{ date: "2026-01-01", weightKg: 75 },
	],
	[{ id: "p1", takenOn: "2026-03-01" }],
);

describe("filterByRange", () => {
	it("keeps points inside the range", () => {
		expect(
			filterByRange(series, "90", "2026-03-15").map((point) => point.date),
		).toEqual(["2026-01-01", "2026-03-01"]);
	});

	it("keeps everything for all", () => {
		expect(filterByRange(series, "all", "2026-03-15")).toEqual(series);
	});
});

describe("fillNearestWeight", () => {
	it("fills photo-only days from the previous weight", () => {
		const filled = fillNearestWeight(series);
		expect(filled.find((point) => point.date === "2026-03-01")?.weightKg).toBe(
			75,
		);
	});
});

const chartEntry = (
	id: string,
	date: string,
	weightKg: number,
	note: string | null = null,
) => ({
	id,
	date,
	weightKg,
	note,
	createdAt: `${date}T00:00:00.000Z`,
	updatedAt: `${date}T00:00:00.000Z`,
});

describe("getYAxisDomain", () => {
	it("uses proportional padding for a narrow range", () => {
		const [low, high] = getYAxisDomain([70, 72], null) ?? [];

		expect(low).toBe(69.5);
		expect(high).toBe(72.5);
	});

	it("includes the goal value in the range", () => {
		const [low, high] = getYAxisDomain([70, 72], 60) ?? [];

		expect(low).toBeLessThanOrEqual(60);
		expect(high).toBeGreaterThanOrEqual(72);
	});
});

describe("WeightChart", () => {
	it("shows a hint with fewer than three points in the range", () => {
		render(
			<WeightChart
				entries={[chartEntry("e1", "2026-01-01", 75)]}
				photos={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		expect(
			screen.getByText("Not enough data in this range."),
		).toBeInTheDocument();
	});

	it("hides the hint with at least three points in the range", () => {
		render(
			<WeightChart
				entries={[
					chartEntry("e1", "2026-01-01", 75),
					chartEntry("e2", "2026-01-08", 74),
					chartEntry("e3", "2026-01-15", 73),
				]}
				photos={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		expect(
			screen.queryByText("Not enough data in this range."),
		).not.toBeInTheDocument();
	});

	it("keeps the screen-reader summary for the selected range", () => {
		render(
			<WeightChart
				entries={[
					chartEntry("e1", "2026-01-01", 80),
					chartEntry("e2", "2026-01-08", 78),
					chartEntry("e3", "2026-01-15", 75),
				]}
				photos={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		expect(
			screen.getByText(
				"Weight went from 80.0 kg to 75.0 kg over the selected range.",
			),
		).toBeInTheDocument();
	});

	it("draws a moving average line when there are enough recent points", () => {
		const { container } = render(
			<WeightChart
				entries={[
					chartEntry("e1", "2026-01-01", 80),
					chartEntry("e2", "2026-01-02", 78),
					chartEntry("e3", "2026-01-03", 76),
				]}
				photos={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		expect(container.querySelectorAll(".recharts-line-curve")).toHaveLength(2);
	});

	it("omits the average line until there are enough recent points", () => {
		const { container } = render(
			<WeightChart
				entries={[
					chartEntry("e1", "2026-01-01", 80),
					chartEntry("e2", "2026-01-02", 78),
				]}
				photos={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		expect(container.querySelectorAll(".recharts-line-curve")).toHaveLength(1);
	});

	it("renders an accessible chart with range controls", () => {
		render(
			<WeightChart
				entries={[
					{
						id: "e1",
						date: "2026-01-01",
						weightKg: 75,
						note: null,
						createdAt: "2026-01-01T00:00:00.000Z",
						updatedAt: "2026-01-01T00:00:00.000Z",
					},
				]}
				photos={[]}
				goal={null}
				unit="KG"
			/>,
		);

		expect(
			screen.getByRole("figure", { name: "Weight trend" }),
		).toBeInTheDocument();
		expect(screen.getByRole("radio", { name: "30D" })).toBeInTheDocument();
		expect(screen.getByRole("radio", { name: "All" })).toBeInTheDocument();
	});

	it("shows an empty state without data", () => {
		render(<WeightChart entries={[]} photos={[]} goal={null} unit="KG" />);
		expect(
			screen.getByText("Add a weight entry to see your trend."),
		).toBeInTheDocument();
	});
});

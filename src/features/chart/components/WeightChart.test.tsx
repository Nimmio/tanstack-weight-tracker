import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { buildSeries } from "../buildSeries";
import { fillNearestWeight, filterByRange, WeightChart } from "./WeightChart";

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

describe("WeightChart", () => {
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
			screen.getByRole("figure", { name: "Weight trend in kg" }),
		).toBeInTheDocument();
		expect(screen.getByRole("radio", { name: "30 days" })).toBeInTheDocument();
		expect(screen.getByRole("radio", { name: "All" })).toBeInTheDocument();
	});

	it("shows an empty state without data", () => {
		render(<WeightChart entries={[]} photos={[]} goal={null} unit="KG" />);
		expect(
			screen.getByText("Add a weight entry to see your trend."),
		).toBeInTheDocument();
	});
});

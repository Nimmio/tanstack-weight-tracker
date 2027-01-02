import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { cloneElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { buildSeries } from "../buildSeries";
import {
	fillNearestWeight,
	filterByRange,
	getYAxisScale,
	goalBoundaryDates,
	visibleBoundaryDates,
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
	[{ date: "2026-03-01", count: 1 }],
);

describe("filterByRange", () => {
	it("keeps points inside the range", () => {
		expect(
			filterByRange(series, "90", "2026-03-15").map((point) => point.date),
		).toEqual(["2026-01-01", "2026-03-01"]);
	});

	it("covers exactly the selected number of days including today", () => {
		const days = buildSeries(
			[
				{ date: "2026-02-13", weightKg: 80 },
				{ date: "2026-02-14", weightKg: 79 },
				{ date: "2026-03-15", weightKg: 78 },
			],
			[],
		);

		expect(
			filterByRange(days, "30", "2026-03-15").map((point) => point.date),
		).toEqual(["2026-02-14", "2026-03-15"]);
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

describe("visibleBoundaryDates", () => {
	const dates = ["2026-01-05", "2026-01-10"];

	it("keeps boundaries on their own date, even without an entry", () => {
		expect(visibleBoundaryDates(["2026-01-05", "2026-01-07"], dates)).toEqual([
			"2026-01-05",
			"2026-01-07",
		]);
	});

	it("drops boundaries outside the chart", () => {
		expect(visibleBoundaryDates(["2026-01-01", "2026-01-11"], dates)).toEqual(
			[],
		);
		expect(visibleBoundaryDates(["2026-01-01"], [])).toEqual([]);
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

describe("getYAxisScale", () => {
	it("uses round bounds and steps", () => {
		expect(getYAxisScale([81.3, 87.2], null)).toEqual({
			domain: [80, 88],
			ticks: [80, 82, 84, 86, 88],
		});
		expect(getYAxisScale([179.2, 192.2], null)).toEqual({
			domain: [175, 195],
			ticks: [175, 180, 185, 190, 195],
		});
	});

	it("surrounds a single value", () => {
		expect(getYAxisScale([81.3], null)).toEqual({
			domain: [81, 82],
			ticks: [81, 82],
		});
		expect(getYAxisScale([80], null)).toEqual({
			domain: [79, 81],
			ticks: [79, 80, 81],
		});
		expect(getYAxisScale([], null)).toBeUndefined();
	});

	it("includes the goal value in the range", () => {
		const scale = getYAxisScale([70, 72], 60);

		expect(scale?.domain[0]).toBeLessThanOrEqual(60);
		expect(scale?.domain[1]).toBeGreaterThanOrEqual(72);
	});
});

describe("goalBoundaryDates", () => {
	it("returns unique sorted phase boundary dates", () => {
		const base = {
			targetWeightKg: 70,
			startWeightKg: 80,
			targetDate: null,
			type: "CUT" as const,
			status: "DONE" as const,
			bandKg: null,
			updatedAt: "2026-01-01T00:00:00.000Z",
		};
		expect(
			goalBoundaryDates([
				{
					...base,
					id: "g1",
					createdAt: "2026-01-01T12:00:00.000Z",
					endedAt: "2026-02-01T12:00:00.000Z",
				},
				{
					...base,
					id: "g2",
					status: "ACTIVE",
					createdAt: "2026-02-01T12:00:00.000Z",
					endedAt: null,
				},
			]),
		).toEqual(["2026-01-01", "2026-02-01"]);
	});
});

describe("goalBoundaryDates time zone", () => {
	const originalTimeZone = process.env.TZ;
	afterEach(() => {
		if (originalTimeZone === undefined) {
			delete process.env.TZ;
		} else {
			process.env.TZ = originalTimeZone;
		}
	});

	it("uses the local calendar day of the goal timestamps", () => {
		process.env.TZ = "Europe/Berlin";

		expect(
			goalBoundaryDates([
				{
					id: "g1",
					targetWeightKg: 70,
					startWeightKg: 80,
					targetDate: null,
					type: "CUT",
					status: "ACTIVE",
					bandKg: null,
					endedAt: null,
					createdAt: "2026-06-01T22:30:00.000Z",
					updatedAt: "2026-06-01T22:30:00.000Z",
				},
			]),
		).toEqual(["2026-06-02"]);
	});
});

const averageEntries = [
	chartEntry("e1", "2026-01-01", 80),
	chartEntry("e2", "2026-01-02", 78),
	chartEntry("e3", "2026-01-03", 76),
];

describe("WeightChart", () => {
	beforeEach(() => {
		window.localStorage.clear();
	});

	it("shows a hint with fewer than three points in the range", () => {
		render(
			<WeightChart
				entries={[chartEntry("e1", "2026-01-01", 75)]}
				photoDays={[]}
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
				photoDays={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		expect(
			screen.queryByText("Not enough data in this range."),
		).not.toBeInTheDocument();
	});

	it("offers all entries when the selected range is empty", () => {
		render(
			<WeightChart
				entries={averageEntries.map((entry) => ({
					...entry,
					date: entry.date.replace("2026", "2020"),
				}))}
				photoDays={[]}
				goal={null}
				unit="KG"
			/>,
		);

		expect(screen.getByText("No entries in this range.")).toBeInTheDocument();
		expect(
			screen.queryByText("Not enough data in this range."),
		).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "View all" }));

		expect(screen.getByRole("radio", { name: "All" })).toBeChecked();
		expect(
			screen.queryByText("No entries in this range."),
		).not.toBeInTheDocument();
	});

	it("bridges a gap with a straight dashed line", () => {
		const { container } = render(
			<WeightChart
				entries={[
					chartEntry("e1", "2026-01-01", 80),
					chartEntry("e2", "2026-01-02", 79),
					chartEntry("e3", "2026-01-20", 78),
					chartEntry("e4", "2026-01-21", 77),
				]}
				photoDays={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		expect(
			container.querySelectorAll(".recharts-reference-line-line"),
		).toHaveLength(1);
	});

	it("mentions the 7-day average in the screen-reader summary", () => {
		render(
			<WeightChart
				entries={averageEntries}
				photoDays={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		expect(
			screen.getByText("The 7-day average ended at 78.0 kg."),
		).toBeInTheDocument();
	});

	it("keeps the screen-reader summary for the selected range", () => {
		render(
			<WeightChart
				entries={[
					chartEntry("e1", "2026-01-01", 80),
					chartEntry("e2", "2026-01-08", 78),
					chartEntry("e3", "2026-01-15", 75),
				]}
				photoDays={[]}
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
		expect(
			screen.getByText("Change over the selected range: -5.0 kg."),
		).toBeInTheDocument();
	});

	it("draws a moving average line when there are enough recent points", async () => {
		const { container } = render(
			<WeightChart
				entries={averageEntries}
				photoDays={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		// The raised average sits in a chart layer that mounts a frame later.
		await waitFor(() =>
			expect(container.querySelectorAll(".recharts-line-curve")).toHaveLength(
				2,
			),
		);
		expect(screen.getByRole("switch", { name: "7-day average" })).toBeChecked();
	});

	it("hides the average line when toggled off and remembers the choice", () => {
		const { container } = render(
			<WeightChart
				entries={averageEntries}
				photoDays={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		fireEvent.click(screen.getByRole("switch", { name: "7-day average" }));

		expect(container.querySelectorAll(".recharts-line-curve")).toHaveLength(1);
		expect(window.localStorage.getItem("weight-tracker.chart-average")).toBe(
			"false",
		);
	});

	it("restores the hidden average preference on mount", () => {
		window.localStorage.setItem("weight-tracker.chart-average", "false");
		const { container } = render(
			<WeightChart
				entries={averageEntries}
				photoDays={[]}
				goal={null}
				unit="LB"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		expect(container.querySelectorAll(".recharts-line-curve")).toHaveLength(1);
		expect(
			screen.getByRole("switch", { name: "7-day average" }),
		).not.toBeChecked();
	});

	it("omits the average line until there are enough recent points", () => {
		const { container } = render(
			<WeightChart
				entries={[
					chartEntry("e1", "2026-01-01", 80),
					chartEntry("e2", "2026-01-02", 78),
				]}
				photoDays={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		expect(container.querySelectorAll(".recharts-line-curve")).toHaveLength(1);
		expect(
			screen.queryByRole("switch", { name: "7-day average" }),
		).not.toBeInTheDocument();
	});

	it("draws the lines at once, without an entry animation", async () => {
		const { container } = render(
			<WeightChart
				entries={averageEntries}
				photoDays={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		await waitFor(() =>
			expect(container.querySelectorAll(".recharts-line-curve")).toHaveLength(
				2,
			),
		);
		const curves = container.querySelectorAll(".recharts-line-curve");
		for (const curve of curves) {
			expect(curve.getAttribute("stroke-dasharray")).toBeNull();
		}
	});

	it("keeps the average on top when older segments appear", async () => {
		vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-06-15T12:00Z") });
		try {
			const { container } = render(
				<WeightChart
					entries={[
						// More than a year old, then a gap, then recent entries.
						chartEntry("a1", "2024-01-01", 90),
						chartEntry("a2", "2024-01-02", 89),
						chartEntry("b1", "2025-09-01", 85),
						chartEntry("b2", "2025-09-02", 84),
						chartEntry("c1", "2026-06-01", 80),
						chartEntry("c2", "2026-06-02", 79),
						chartEntry("c3", "2026-06-03", 78),
					]}
					photoDays={[]}
					goal={null}
					unit="KG"
				/>,
			);
			const strokes = () =>
				[...container.querySelectorAll(".recharts-line-curve")].map((curve) =>
					curve.getAttribute("stroke"),
				);
			const expectAverageOnTop = () =>
				waitFor(() => {
					expect(strokes().length).toBeGreaterThan(1);
					expect(strokes().at(-1)).toBe("var(--color-average)");
				});

			for (const range of ["90D", "1Y", "All"]) {
				fireEvent.click(screen.getByRole("radio", { name: range }));
				await expectAverageOnTop();
			}
			const toggle = screen.getByRole("switch", { name: "7-day average" });
			fireEvent.click(toggle);
			expect(strokes()).not.toContain("var(--color-average)");
			fireEvent.click(toggle);
			await expectAverageOnTop();
			fireEvent.click(screen.getByRole("radio", { name: "90D" }));
			fireEvent.click(screen.getByRole("radio", { name: "All" }));
			await expectAverageOnTop();
		} finally {
			vi.useRealTimers();
		}
	});

	it("draws photo dots without the average color", () => {
		render(
			<WeightChart
				entries={averageEntries}
				photoDays={[{ date: "2026-01-02", count: 1, firstPhotoId: "p1" }]}
				goal={null}
				unit="KG"
				onPhotoDayClick={vi.fn()}
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		const marker = screen.getByRole("button", {
			name: "Show photos from January 2, 2026",
		});
		expect(marker).toHaveAttribute("fill", "var(--card)");
		expect(marker).toHaveAttribute("stroke", "var(--foreground)");
		expect(marker).toHaveAttribute("stroke-width", "2");
	});

	it("keeps the unit out of the y-axis tick labels", () => {
		const { container } = render(
			<WeightChart
				entries={averageEntries}
				photoDays={[]}
				goal={null}
				unit="KG"
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		const ticks = container.querySelectorAll(
			".recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value",
		);
		expect(ticks.length).toBeGreaterThan(0);
		for (const tick of ticks) {
			expect(tick.textContent ?? "").not.toContain("kg");
		}
	});

	it("uses the app language for decimal y-axis ticks", () => {
		overwriteGetLocale(() => "de");
		try {
			const { container } = render(
				<WeightChart
					entries={[
						chartEntry("e1", "2026-01-01", 70),
						chartEntry("e2", "2026-01-02", 71),
						chartEntry("e3", "2026-01-03", 72),
					]}
					photoDays={[]}
					goal={null}
					unit="KG"
				/>,
			);
			fireEvent.click(screen.getByRole("radio", { name: "Alle" }));

			const ticks = [
				...container.querySelectorAll(
					".recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value",
				),
			].map((tick) => tick.textContent ?? "");
			expect(ticks.some((tick) => /^\d+,\d$/.test(tick))).toBe(true);
			expect(ticks.join(" ")).not.toContain(".");
		} finally {
			overwriteGetLocale(() => "en");
		}
	});

	it("uses a short goal label below the line on narrow viewports", () => {
		const originalMatchMedia = window.matchMedia;
		window.matchMedia = vi.fn().mockImplementation((query: string) => ({
			matches: query.includes("max-width: 480px"),
			media: query,
			onchange: null,
			addListener: vi.fn(),
			removeListener: vi.fn(),
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			dispatchEvent: vi.fn(),
		}));

		try {
			const goal = {
				id: "goal-1",
				targetWeightKg: 70,
				startWeightKg: 80,
				targetDate: null,
				type: "CUT" as const,
				status: "ACTIVE" as const,
				bandKg: null,
				endedAt: null,
				createdAt: "2025-12-01T00:00:00.000Z",
				updatedAt: "2025-12-01T00:00:00.000Z",
			};
			render(
				<WeightChart
					entries={averageEntries}
					photoDays={[]}
					goal={goal}
					unit="KG"
				/>,
			);
			fireEvent.click(screen.getByRole("radio", { name: "All" }));

			expect(screen.getByText("Goal 70.0")).toBeInTheDocument();
			expect(screen.queryByText("Goal 70.0 kg")).not.toBeInTheDocument();
		} finally {
			window.matchMedia = originalMatchMedia;
		}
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
				photoDays={[]}
				goal={null}
				unit="KG"
			/>,
		);

		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		expect(
			screen.getByRole("figure", { name: "Weight trend" }),
		).toBeInTheDocument();
		expect(screen.getByRole("radio", { name: "30D" })).toBeInTheDocument();
		expect(screen.getByRole("radio", { name: "All" })).toBeInTheDocument();
	});

	it("renders photo markers as focusable buttons with a focus style", () => {
		const onPhotoDayClick = vi.fn();
		render(
			<WeightChart
				entries={[
					chartEntry("e1", "2026-01-01", 75),
					chartEntry("e2", "2026-01-08", 74),
					chartEntry("e3", "2026-01-15", 73),
				]}
				photoDays={[{ date: "2026-01-08", count: 1, firstPhotoId: "p1" }]}
				goal={null}
				unit="KG"
				onPhotoDayClick={onPhotoDayClick}
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		const marker = screen.getByRole("button", {
			name: "Show photos from January 8, 2026",
		});
		expect(marker).toHaveAttribute("tabindex", "0");
		expect(marker).toHaveClass("chart-photo-marker");
		fireEvent.keyDown(marker, { key: "Enter" });
		expect(onPhotoDayClick).toHaveBeenCalledWith("2026-01-08");
	});

	it("does not count photo-only days as logged weights", () => {
		render(
			<WeightChart
				entries={[
					chartEntry("e1", "2026-01-01", 80),
					chartEntry("e2", "2026-01-08", 78),
				]}
				photoDays={[{ date: "2026-01-10", count: 2, firstPhotoId: "p1" }]}
				goal={null}
				unit="KG"
				onPhotoDayClick={vi.fn()}
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));

		expect(
			screen.getByText("Not enough data in this range."),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", {
				name: "Show photos from January 10, 2026",
			}),
		).toBeInTheDocument();
	});

	it("opens a photo day from the non-SVG buttons", () => {
		const onPhotoDayClick = vi.fn();
		render(
			<WeightChart
				entries={averageEntries}
				photoDays={[{ date: "2026-01-02", count: 1, firstPhotoId: "p1" }]}
				goal={null}
				unit="KG"
				onPhotoDayClick={onPhotoDayClick}
			/>,
		);
		fireEvent.click(screen.getByRole("radio", { name: "All" }));
		fireEvent.click(
			screen.getByRole("button", { name: "Open photos from January 2, 2026" }),
		);

		expect(onPhotoDayClick).toHaveBeenCalledWith("2026-01-02");
	});

	it("shows an empty state without data", () => {
		render(<WeightChart entries={[]} photoDays={[]} goal={null} unit="KG" />);
		expect(
			screen.getByText("Add a weight entry to see your trend."),
		).toBeInTheDocument();
	});
});

describe("WeightChart time axis", () => {
	const renderAll = (
		props: Partial<Parameters<typeof WeightChart>[0]> & {
			entries: Parameters<typeof WeightChart>[0]["entries"];
		},
		range = "All",
	) => {
		const view = render(
			<WeightChart photoDays={[]} goal={null} unit="KG" {...props} />,
		);
		fireEvent.click(screen.getByRole("radio", { name: range }));
		return view.container;
	};
	const dotPositions = (container: HTMLElement) =>
		// Sorted, because the dots are spread over two line series.
		[...container.querySelectorAll(".recharts-line-dots circle")]
			.map((dot) => Number(dot.getAttribute("cx")))
			.sort((a, b) => a - b);
	const tickLabels = (container: HTMLElement) =>
		[
			...container.querySelectorAll(
				".recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value",
			),
		].map((tick) => tick.textContent ?? "");

	beforeEach(() => {
		window.localStorage.clear();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	/** Renders the 90-day range as seen on the day after the test entries. */
	const renderRecent = (props: Parameters<typeof renderAll>[0]) => {
		vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-02-01T12:00Z") });
		return renderAll(props, "90D");
	};

	it("spaces entries and photo markers in proportion to the days between", () => {
		const container = renderRecent({
			entries: [
				chartEntry("e1", "2026-01-01", 80),
				chartEntry("e2", "2026-01-02", 79),
				chartEntry("e3", "2026-01-31", 75),
			],
			photoDays: [{ date: "2026-01-11", count: 1, firstPhotoId: "p1" }],
			onPhotoDayClick: vi.fn(),
		});

		const [first, second, photo, last] = dotPositions(container);
		const perDay = (last - first) / 30;
		expect(perDay).toBeGreaterThan(0);
		expect(second - first).toBeCloseTo(perDay, 3);
		expect(photo - first).toBeCloseTo(perDay * 10, 3);
	});

	it("draws a goal phase line at its true date between two entries", () => {
		const container = renderAll({
			entries: [
				chartEntry("e1", "2026-01-01", 80),
				chartEntry("e2", "2026-01-31", 75),
			],
			goals: [
				{
					id: "g1",
					targetWeightKg: 70,
					startWeightKg: 80,
					targetDate: null,
					type: "CUT",
					status: "ACTIVE",
					bandKg: null,
					endedAt: null,
					createdAt: "2026-01-11T12:00:00.000Z",
					updatedAt: "2026-01-11T12:00:00.000Z",
				},
			],
		});

		const [first, last] = dotPositions(container);
		const line = container.querySelector(".recharts-reference-line-line");
		expect(Number(line?.getAttribute("x1"))).toBeCloseTo(
			first + (last - first) / 3,
			3,
		);
	});

	it("centers a single entry and labels only its date", () => {
		const container = renderAll({
			entries: [chartEntry("e1", "2026-01-01", 80)],
		});

		expect(tickLabels(container)).toEqual(["Jan 1"]);
		const [x] = dotPositions(container);
		const grid = container.querySelector(
			".recharts-cartesian-grid-horizontal line",
		);
		const left = Number(grid?.getAttribute("x1"));
		const right = Number(grid?.getAttribute("x2"));
		expect(x).toBeCloseTo((left + right) / 2, 3);
	});

	it("labels two neighboring days once each", () => {
		const container = renderAll({
			entries: [
				chartEntry("e1", "2026-01-01", 80),
				chartEntry("e2", "2026-01-02", 79),
			],
		});

		expect(tickLabels(container)).toEqual(["Jan 1", "Jan 2"]);
	});

	it("adds the year to labels over long ranges without repeats", () => {
		const container = renderAll({
			entries: [
				chartEntry("e1", "2022-01-01", 80),
				chartEntry("e2", "2026-01-01", 75),
			],
		});

		const labels = tickLabels(container);
		expect(labels.length).toBeGreaterThanOrEqual(2);
		expect(new Set(labels).size).toBe(labels.length);
		expect(labels[0]).toBe("Jan 1, 2022");
		expect(labels[labels.length - 1]).toBe("Jan 1, 2026");
	});

	it("shows no date labels when the range has no data", () => {
		const { container } = render(
			<WeightChart
				entries={[chartEntry("e1", "2020-01-01", 80)]}
				photoDays={[]}
				goal={null}
				unit="KG"
			/>,
		);

		expect(tickLabels(container)).toEqual([]);
	});

	it("shows the entry nearest to the pointer in the tooltip", async () => {
		const container = renderRecent({
			entries: [
				chartEntry("e1", "2026-01-01", 80),
				chartEntry("e2", "2026-01-02", 79),
				chartEntry("e3", "2026-01-31", 75),
			],
		});

		const [, second] = dotPositions(container);
		const chart = container.querySelector(".recharts-wrapper") as HTMLElement;
		// 40px right of January 2 is still far closer to it than to January 31.
		fireEvent.mouseMove(chart, { clientX: second + 40, clientY: 100 });

		expect(await screen.findByText("January 2, 2026")).toBeInTheDocument();
		expect(screen.getByText("79.0 kg")).toBeInTheDocument();
	});
});

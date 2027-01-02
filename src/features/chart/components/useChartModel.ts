import type { ChartConfig } from "#/components/ui/chart";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { PhotoDay } from "#/features/photos/server/photos.repo";
import type { WeightUnit } from "#/features/settings/schemas";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { addDaysIso, formatIsoDate, todayIso } from "#/lib/dates";
import { formatNumber } from "#/lib/format";
import { niceStep } from "#/lib/nice-step";
import { toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { buildSeries, type ChartPoint } from "../buildSeries";
import { splitAtGaps } from "../gaps";
import { toAxisTime } from "../timeScale";

export type RangeKey = "30" | "90" | "365" | "all";

export type ChartDatum = ChartPoint & {
	/** Position on the time axis. */
	time: number;
	weight: number | null;
	avg: number | null;
	/** The weight again, split over two series so the line breaks at gaps. */
	weightEven: number | null;
	weightOdd: number | null;
	/** True when no neighbor shares the section, so only a dot can show it. */
	isolated: boolean;
};

/**
 * Filters a series to the selected number of calendar days, including today.
 *
 * @param series - Ascending chart points.
 * @param range - Days to keep, or "all".
 * @param today - Today's plain date, injectable for tests.
 * @returns The filtered points.
 */
export function filterByRange(
	series: ChartPoint[],
	range: RangeKey,
	today = todayIso(),
): ChartPoint[] {
	if (range === "all") {
		return series;
	}
	const cutoff = addDaysIso(today, 1 - Number(range));
	return series.filter((point) => point.date >= cutoff);
}

/**
 * Fills photo-only points with the nearest recorded weight so markers sit on the
 * line. Prefers the previous weight and falls back to the next one.
 *
 * @param series - Ascending chart points.
 * @returns Points with a numeric weight wherever any weight exists.
 */
export function fillNearestWeight(series: ChartPoint[]): ChartPoint[] {
	let nearest = series.find((point) => point.weightKg !== null)?.weightKg;
	if (nearest === undefined) {
		return series;
	}

	return series.map((point) => {
		if (point.weightKg !== null) {
			nearest = point.weightKg;
			return point;
		}
		return { ...point, weightKg: nearest ?? null };
	});
}

/**
 * Builds a Y axis with round bounds and ticks and 5 % room around the data,
 * keeping the goal value inside the chart when present.
 *
 * @param values - Weight values in display units.
 * @param goalValue - The goal value in display units, or null.
 * @returns Domain and ticks, or undefined without values.
 */
export function getYAxisScale(
	values: number[],
	goalValue: number | null,
): { domain: [number, number]; ticks: number[] } | undefined {
	const points = goalValue !== null ? [...values, goalValue] : values;
	if (points.length === 0) {
		return undefined;
	}
	const min = Math.min(...points);
	const max = Math.max(...points);
	const padding = (max - min) * 0.05;
	const step = Math.max(0.5, niceStep(max - min, 4));
	let first = Math.floor((min - padding) / step);
	let last = Math.ceil((max + padding) / step);
	if (first === last) {
		first -= 1;
		last += 1;
	}
	const ticks = Array.from(
		{ length: last - first + 1 },
		(_, index) => (first + index) * step,
	);
	return { domain: [ticks[0], ticks[ticks.length - 1]], ticks };
}

/**
 * Collects unique local calendar dates where goal phases start or end. The
 * timestamps are instants, so their UTC date can be a day off for the user.
 *
 * @param goals - Goal history.
 * @returns Sorted unique boundary dates.
 */
export function goalBoundaryDates(goals: GoalDto[]): string[] {
	const dates = new Set<string>();
	for (const goal of goals) {
		dates.add(formatIsoDate(new Date(goal.createdAt)));
		if (goal.endedAt) dates.add(formatIsoDate(new Date(goal.endedAt)));
	}
	return [...dates].sort((a, b) => a.localeCompare(b));
}

/**
 * Keeps the phase boundaries that fall between the first and last charted date,
 * so a line outside the data cannot stretch the time axis.
 *
 * @param boundaries - Plain boundary dates.
 * @param chartDates - Ascending dates of the charted points.
 * @returns The boundaries inside the charted period.
 */
export function visibleBoundaryDates(
	boundaries: string[],
	chartDates: string[],
): string[] {
	const first = chartDates[0];
	const last = chartDates[chartDates.length - 1];
	if (first === undefined || last === undefined) {
		return [];
	}
	return boundaries.filter((date) => date >= first && date <= last);
}

type ChartModelInput = {
	entries: WeightEntryDto[];
	photoDays: PhotoDay[];
	goal: GoalDto | null;
	goals: GoalDto[];
	unit: WeightUnit;
	range: RangeKey;
	showAverage: boolean;
};

/**
 * Prepares the chart series, domain, series config, and summary values for the
 * current range and unit.
 *
 * @param input - Entries, photo days, goal history, unit, range, and average toggle.
 * @returns Display-ready data and precomputed summary values.
 */
export function useChartModel({
	entries,
	photoDays,
	goal,
	goals,
	unit,
	range,
	showAverage,
}: ChartModelInput) {
	// Fill before filtering so a photo day can use a weight from before the range.
	const series = filterByRange(
		fillNearestWeight(buildSeries(entries, photoDays)),
		range,
	);
	const chartDates = series.map((point) => point.date);
	const boundaryDates = visibleBoundaryDates(
		goalBoundaryDates(goals),
		chartDates,
	);
	const symbol = unitSymbol(unit);
	const goalValue = goal ? toDisplay(goal.targetWeightKg, unit) : null;
	const { segments, gaps } = splitAtGaps(series);
	const data: ChartDatum[] = series.map((point, index) => {
		const weight =
			point.weightKg === null ? null : toDisplay(point.weightKg, unit);
		const segment = segments[index];
		return {
			...point,
			time: toAxisTime(point.date),
			weight,
			avg: point.avgKg === null ? null : toDisplay(point.avgKg, unit),
			weightEven: segment % 2 === 0 ? weight : null,
			weightOdd: segment % 2 === 1 ? weight : null,
			isolated:
				segments[index - 1] !== segment && segments[index + 1] !== segment,
		};
	});
	const gapLines = gaps.flatMap(([from, to]) => {
		const start = data[from];
		const end = data[to];
		if (start.weight === null || end.weight === null) return [];
		return [
			[
				{ x: start.time, y: start.weight },
				{ x: end.time, y: end.weight },
			] as const,
		];
	});
	const displayWeights = data
		.map((point) => point.weight)
		.filter((weight): weight is number => weight !== null);
	const yScale = getYAxisScale(displayWeights, goalValue);

	const config = {
		weight: {
			label: m.weight_series_label({ unit: symbol }),
			color: "var(--chart-1)",
		},
		average: {
			label: m.chart_average_series({ unit: symbol }),
			color: "var(--chart-2)",
		},
	} satisfies ChartConfig;

	// Only logged weights count for the summary, not values filled for markers.
	const weightedPoints = data.filter(
		(point): point is ChartDatum & { weight: number } =>
			point.hasWeight && point.weight !== null,
	);
	const firstWeight = weightedPoints[0]?.weight;
	const lastWeight = weightedPoints[weightedPoints.length - 1]?.weight;
	const weightChange =
		firstWeight !== undefined && lastWeight !== undefined
			? lastWeight - firstWeight
			: null;
	const weightChangeText =
		weightChange === null
			? null
			: `${weightChange > 0 ? "+" : weightChange < 0 ? "-" : ""}${formatNumber(Math.abs(weightChange))} ${symbol}`;
	const photoPoints = data.filter((point) => point.photoCount > 0);
	const averagePoints = data.filter(
		(point): point is ChartDatum & { avg: number } => point.avg !== null,
	);
	const lastAverage = averagePoints[averagePoints.length - 1]?.avg;
	const hasAverage = averagePoints.length > 0;

	return {
		chartDates,
		boundaryDates,
		symbol,
		goalValue,
		data,
		yScale,
		gapLines,
		config,
		weightedPoints,
		firstWeight,
		lastWeight,
		weightChangeText,
		photoPoints,
		lastAverage,
		hasAverage,
		showAverage,
	};
}

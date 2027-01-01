import type { AxisDomain } from "recharts/types/util/types";
import type { ChartConfig } from "#/components/ui/chart";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { PhotoWithUrl } from "#/features/photos/server/photos.service";
import type { WeightUnit } from "#/features/settings/schemas";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { todayIso } from "#/lib/dates";
import { formatNumber } from "#/lib/format";
import { toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { buildSeries, type ChartPoint } from "../buildSeries";

export type RangeKey = "30" | "90" | "365" | "all";

export type ChartDatum = ChartPoint & {
	weight: number | null;
	avg: number | null;
};

/**
 * Filters a series to the selected range ending today.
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
	const cutoff = new Date(`${today}T00:00:00.000Z`);
	cutoff.setUTCDate(cutoff.getUTCDate() - Number(range));
	const cutoffIso = cutoff.toISOString().slice(0, 10);
	return series.filter((point) => point.date >= cutoffIso);
}

/**
 * Fills photo-only points with the nearest recorded weight so markers sit on the
 * line. Prefers the previous weight and falls back to the next one.
 *
 * @param series - Ascending chart points.
 * @returns Points with a numeric weight wherever any weight exists.
 */
export function fillNearestWeight(series: ChartPoint[]): ChartPoint[] {
	const weights = series
		.map((point, index) => ({ index, weight: point.weightKg }))
		.filter(
			(item): item is { index: number; weight: number } => item.weight !== null,
		);

	if (weights.length === 0) {
		return series;
	}

	return series.map((point, index) => {
		if (point.weightKg !== null) {
			return point;
		}
		const previous = [...weights].reverse().find((item) => item.index < index);
		const next = weights.find((item) => item.index > index);
		return { ...point, weightKg: (previous ?? next)?.weight ?? null };
	});
}

/**
 * Builds a padded Y-axis domain proportional to the data range, keeping the
 * goal value inside the chart when present.
 *
 * @param values - Weight values in display units.
 * @param goalValue - The goal value in display units, or null.
 * @returns Rounded lower and upper bounds, or undefined without values.
 */
export function getYAxisDomain(
	values: number[],
	goalValue: number | null,
): [number, number] | undefined {
	const points = goalValue !== null ? [...values, goalValue] : values;
	if (points.length === 0) {
		return undefined;
	}
	const min = Math.min(...points);
	const max = Math.max(...points);
	const padding = Math.max(0.5, (max - min) * 0.15);
	const round = (value: number) => Math.round(value * 10) / 10;
	return [round(min - padding), round(max + padding)];
}

/**
 * Collects unique plain dates where goal phases start or end.
 *
 * @param goals - Goal history.
 * @returns Sorted unique boundary dates.
 */
export function goalBoundaryDates(goals: GoalDto[]): string[] {
	const dates = new Set<string>();
	for (const goal of goals) {
		dates.add(goal.createdAt.slice(0, 10));
		if (goal.endedAt) dates.add(goal.endedAt.slice(0, 10));
	}
	return [...dates].sort((a, b) => a.localeCompare(b));
}

type ChartModelInput = {
	entries: WeightEntryDto[];
	photos: PhotoWithUrl[];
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
 * @param input - Entries, photos, goal history, unit, range, and average toggle.
 * @returns Display-ready data and precomputed summary values.
 */
export function useChartModel({
	entries,
	photos,
	goal,
	goals,
	unit,
	range,
	showAverage,
}: ChartModelInput) {
	const series = fillNearestWeight(
		filterByRange(buildSeries(entries, photos), range),
	);
	const dataDates = new Set(series.map((point) => point.date));
	const boundaryDates = goalBoundaryDates(goals).filter((date) =>
		dataDates.has(date),
	);
	const symbol = unitSymbol(unit);
	const goalValue = goal ? toDisplay(goal.targetWeightKg, unit) : null;
	const data: ChartDatum[] = series.map((point) => ({
		...point,
		weight: point.weightKg === null ? null : toDisplay(point.weightKg, unit),
		avg: point.avgKg === null ? null : toDisplay(point.avgKg, unit),
	}));
	const displayWeights = data
		.map((point) => point.weight)
		.filter((weight): weight is number => weight !== null);
	const yDomain = getYAxisDomain(displayWeights, goalValue) as
		| AxisDomain
		| undefined;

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

	const weightedPoints = data.filter(
		(point): point is ChartDatum & { weight: number } => point.weight !== null,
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
	const photoPoints = data.filter((point) => point.photos.length > 0);
	const averagePoints = data.filter(
		(point): point is ChartDatum & { avg: number } => point.avg !== null,
	);
	const lastAverage = averagePoints[averagePoints.length - 1]?.avg;
	const hasAverage = averagePoints.length > 0;

	return {
		boundaryDates,
		symbol,
		goalValue,
		data,
		yDomain,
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

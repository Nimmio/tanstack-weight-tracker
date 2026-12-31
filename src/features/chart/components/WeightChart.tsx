import { LineChart as LineChartIcon } from "lucide-react";
import { useEffect, useState } from "react";
import {
	CartesianGrid,
	Line,
	LineChart,
	ReferenceLine,
	XAxis,
	YAxis,
} from "recharts";
import type { AxisDomain } from "recharts/types/util/types";
import { Button } from "#/components/ui/button";
import {
	type ChartConfig,
	ChartContainer,
	ChartTooltip,
} from "#/components/ui/chart";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { Switch } from "#/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { PhotoWithUrl } from "#/features/photos/server/photos.service";
import type { WeightUnit } from "#/features/settings/schemas";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { useMediaQuery } from "#/hooks/use-media-query";
import { todayIso } from "#/lib/dates";
import { formatDate, formatNumber } from "#/lib/format";
import { toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { buildSeries, type ChartPoint } from "../buildSeries";
import { WeightTooltipContent } from "./WeightTooltip";

export type RangeKey = "30" | "90" | "365" | "all";

const AVERAGE_PREFERENCE_KEY = "weight-tracker.chart-average";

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

type WeightChartProps = {
	entries: WeightEntryDto[];
	photos: PhotoWithUrl[];
	goal: GoalDto | null;
	goals?: GoalDto[];
	unit: WeightUnit;
	onPhotoDayClick?: (date: string, photos: PhotoWithUrl[]) => void;
};

/**
 * Weight trend chart with a goal line and time range selector.
 *
 * @param props.entries - Weight entries.
 * @param props.photos - Photos for day markers.
 * @param props.goal - The user's active goal, used for the reference line.
 * @param props.goals - Goal history used for phase boundary lines.
 * @param props.unit - The display unit.
 * @param props.onPhotoDayClick - Opens a day's photos when a marker is chosen.
 * @returns The chart card content.
 */
export function WeightChart({
	entries,
	photos,
	goal,
	goals = [],
	unit,
	onPhotoDayClick,
}: WeightChartProps) {
	const [range, setRange] = useState<RangeKey>("90");
	const [showAverage, setShowAverage] = useState(true);
	const prefersReducedMotion = useMediaQuery(
		"(prefers-reduced-motion: reduce)",
	);

	useEffect(() => {
		try {
			if (window.localStorage.getItem(AVERAGE_PREFERENCE_KEY) === "false") {
				setShowAverage(false);
			}
		} catch {
			// Storage can be unavailable in private browsing; keep the default.
		}
	}, []);

	const updateShowAverage = (checked: boolean) => {
		setShowAverage(checked);
		try {
			window.localStorage.setItem(
				AVERAGE_PREFERENCE_KEY,
				checked ? "true" : "false",
			);
		} catch {
			// Ignore storage failures; the toggle still works for this session.
		}
	};

	const series = fillNearestWeight(
		filterByRange(buildSeries(entries, photos), range),
	);
	const dataDates = new Set(series.map((point) => point.date));
	const boundaryDates = goalBoundaryDates(goals).filter((date) =>
		dataDates.has(date),
	);
	const symbol = unitSymbol(unit);
	const goalValue = goal ? toDisplay(goal.targetWeightKg, unit) : null;
	const data = series.map((point) => ({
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

	if (entries.length === 0 && photos.length === 0) {
		return (
			<div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-8 text-center">
				<LineChartIcon
					className="size-8 text-muted-foreground"
					aria-hidden="true"
				/>
				<p className="text-sm text-muted-foreground">
					{m.add_weight_to_see_trend()}
				</p>
			</div>
		);
	}

	const weightedPoints = data.filter(
		(point): point is typeof point & { weight: number } =>
			point.weight !== null,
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
		(point): point is typeof point & { avg: number } => point.avg !== null,
	);
	const lastAverage = averagePoints[averagePoints.length - 1]?.avg;
	const hasAverage = averagePoints.length > 0;

	const openPhotoDay = (point: ChartPoint) => {
		onPhotoDayClick?.(point.date, point.photos as PhotoWithUrl[]);
	};

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-sm font-medium">{m.weight_trend()}</p>
				<div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 sm:w-auto">
					{hasAverage ? (
						<label
							htmlFor="chart-average-toggle"
							className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-muted-foreground"
						>
							<Switch
								id="chart-average-toggle"
								checked={showAverage}
								onCheckedChange={updateShowAverage}
							/>
							{m.chart_average_toggle()}
						</label>
					) : null}
					<ToggleGroup
						type="single"
						size="sm"
						value={range}
						onValueChange={(value) => {
							if (value) {
								setRange(value as RangeKey);
							}
						}}
						aria-label={m.chart_range_label()}
						className="w-full overflow-x-auto sm:w-auto"
					>
						<ToggleGroupItem value="30">{m.range_30d()}</ToggleGroupItem>
						<ToggleGroupItem value="90">{m.range_90d()}</ToggleGroupItem>
						<ToggleGroupItem value="365">{m.range_1y()}</ToggleGroupItem>
						<ToggleGroupItem value="all">{m.range_all()}</ToggleGroupItem>
					</ToggleGroup>
				</div>
			</div>

			<figure aria-label={m.weight_trend()} className="m-0">
				<figcaption className="sr-only">
					{firstWeight !== undefined && lastWeight !== undefined ? (
						<p>
							{m.chart_summary({
								from: `${formatNumber(firstWeight)} ${symbol}`,
								to: `${formatNumber(lastWeight)} ${symbol}`,
							})}
						</p>
					) : null}
					{weightChangeText !== null ? (
						<p>{m.chart_summary_change({ change: weightChangeText })}</p>
					) : null}
					{showAverage && lastAverage !== undefined ? (
						<p>
							{m.chart_summary_average({
								average: `${formatNumber(lastAverage)} ${symbol}`,
							})}
						</p>
					) : null}
				</figcaption>
				<ChartContainer
					config={config}
					className="h-[220px] w-full sm:h-[320px]"
				>
					<LineChart data={data} margin={{ left: 8, right: 16, top: 8 }}>
						<CartesianGrid vertical={false} />
						<XAxis
							dataKey="date"
							tickFormatter={(value: string) => formatDate(value, "short")}
							tickMargin={8}
							minTickGap={24}
						/>
						<YAxis
							unit={` ${symbol}`}
							width={64}
							domain={yDomain}
							tickMargin={4}
						/>
						<ChartTooltip
							cursor={false}
							isAnimationActive={!prefersReducedMotion}
							content={
								<WeightTooltipContent unit={symbol} showAverage={showAverage} />
							}
						/>
						{goal && goalValue !== null ? (
							<ReferenceLine
								y={goalValue}
								stroke="var(--muted-foreground)"
								strokeWidth={1.5}
								strokeDasharray="4 4"
								label={{
									value: m.goal_line_label({
										value: formatNumber(goalValue),
										unit: symbol,
									}),
									position: "insideTopRight",
									fill: "var(--foreground)",
									fontSize: 12,
								}}
							/>
						) : null}
						{boundaryDates.map((date) => (
							<ReferenceLine
								key={date}
								x={date}
								stroke="var(--muted-foreground)"
								strokeWidth={1}
								strokeDasharray="2 4"
								strokeOpacity={0.6}
							/>
						))}
						<Line
							dataKey="weight"
							type="monotone"
							stroke="var(--color-weight)"
							strokeWidth={2}
							isAnimationActive={!prefersReducedMotion}
							dot={(props) => {
								const point = props.payload as ChartPoint;
								if (point?.photos?.length && onPhotoDayClick) {
									return (
										// biome-ignore lint/a11y/useSemanticElements: SVG chart markers cannot be button elements
										<circle
											cx={props.cx}
											cy={props.cy}
											r={7}
											fill="var(--chart-2)"
											stroke="var(--background)"
											strokeWidth={2}
											role="button"
											tabIndex={0}
											aria-label={m.photo_marker({
												date: formatDate(point.date, "long"),
											})}
											className="cursor-pointer"
											onClick={() => openPhotoDay(point)}
											onKeyDown={(event) => {
												if (event.key === "Enter" || event.key === " ") {
													event.preventDefault();
													openPhotoDay(point);
												}
											}}
										/>
									);
								}
								return (
									<circle
										cx={props.cx}
										cy={props.cy}
										r={2}
										fill="var(--color-weight)"
										fillOpacity={0.35}
									/>
								);
							}}
						/>
						{showAverage && hasAverage ? (
							<Line
								dataKey="avg"
								type="monotone"
								stroke="var(--color-average)"
								strokeWidth={3}
								dot={false}
								activeDot={false}
								isAnimationActive={!prefersReducedMotion}
							/>
						) : null}
					</LineChart>
				</ChartContainer>
			</figure>

			{weightedPoints.length < 3 ? (
				<p className="text-sm text-muted-foreground">
					{m.chart_not_enough_data()}
				</p>
			) : null}

			{onPhotoDayClick && photoPoints.length > 0 ? (
				<div className="flex flex-wrap items-center gap-2 text-sm">
					<span className="text-muted-foreground">{m.photo_days()}</span>
					{photoPoints.length <= 4 ? (
						photoPoints.map((point) => (
							<Button
								key={point.date}
								type="button"
								variant="outline"
								size="sm"
								aria-label={m.open_photos_from({
									date: formatDate(point.date, "long"),
								})}
								onClick={() => openPhotoDay(point)}
							>
								{formatDate(point.date, "medium")}
							</Button>
						))
					) : (
						<Popover>
							<PopoverTrigger asChild>
								<Button type="button" variant="outline" size="sm">
									{m.n_photo_days({ count: photoPoints.length })}
								</Button>
							</PopoverTrigger>
							<PopoverContent align="start" className="w-60 p-1">
								<div className="flex flex-col">
									{photoPoints.map((point) => (
										<Button
											key={point.date}
											type="button"
											variant="ghost"
											size="sm"
											className="justify-start"
											aria-label={m.open_photos_from({
												date: formatDate(point.date, "long"),
											})}
											onClick={() => openPhotoDay(point)}
										>
											{formatDate(point.date, "medium")}
										</Button>
									))}
								</div>
							</PopoverContent>
						</Popover>
					)}
				</div>
			) : null}
		</div>
	);
}

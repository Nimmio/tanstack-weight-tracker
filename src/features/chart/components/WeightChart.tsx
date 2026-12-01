import { useState } from "react";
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
	ChartTooltipContent,
} from "#/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { PhotoWithUrl } from "#/features/photos/server/photos.service";
import type { WeightUnit } from "#/features/settings/schemas";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { parseIsoDate, todayIso } from "#/lib/dates";
import { toDisplay, unitSymbol } from "#/lib/units";
import { buildSeries, type ChartPoint } from "../buildSeries";

export type RangeKey = "30" | "90" | "365" | "all";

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

type WeightChartProps = {
	entries: WeightEntryDto[];
	photos: PhotoWithUrl[];
	goal: GoalDto | null;
	unit: WeightUnit;
	onPhotoDayClick?: (date: string, photos: PhotoWithUrl[]) => void;
};

/**
 * Weight trend chart with a goal line and time range selector.
 *
 * @param props.entries - Weight entries.
 * @param props.photos - Photos for day markers.
 * @param props.goal - The user's goal, used for the reference line.
 * @param props.unit - The display unit.
 * @param props.onPhotoDayClick - Opens a day's photos when a marker is chosen.
 * @returns The chart card content.
 */
export function WeightChart({
	entries,
	photos,
	goal,
	unit,
	onPhotoDayClick,
}: WeightChartProps) {
	const [range, setRange] = useState<RangeKey>("90");
	const series = fillNearestWeight(
		filterByRange(buildSeries(entries, photos), range),
	);
	const symbol = unitSymbol(unit);
	const goalValue = goal ? toDisplay(goal.targetWeightKg, unit) : null;
	const yDomain: AxisDomain = goalValue
		? [
				(min: number) => Math.floor(Math.min(min, goalValue) - 1),
				(max: number) => Math.ceil(max + 1),
			]
		: [
				(min: number) => Math.floor(min - 1),
				(max: number) => Math.ceil(max + 1),
			];
	const data = series.map((point) => ({
		...point,
		weight: point.weightKg === null ? null : toDisplay(point.weightKg, unit),
	}));

	const config = {
		weight: {
			label: `Weight (${symbol})`,
			color: "var(--chart-1)",
		},
	} satisfies ChartConfig;

	if (entries.length === 0 && photos.length === 0) {
		return (
			<div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
				Add a weight entry to see your trend.
			</div>
		);
	}

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-sm font-medium">Weight trend</p>
				<ToggleGroup
					type="single"
					size="sm"
					value={range}
					onValueChange={(value) => {
						if (value) {
							setRange(value as RangeKey);
						}
					}}
					aria-label="Chart time range"
				>
					<ToggleGroupItem value="30">30 days</ToggleGroupItem>
					<ToggleGroupItem value="90">90 days</ToggleGroupItem>
					<ToggleGroupItem value="365">1 year</ToggleGroupItem>
					<ToggleGroupItem value="all">All</ToggleGroupItem>
				</ToggleGroup>
			</div>

			<figure aria-label={`Weight trend in ${symbol}`} className="m-0">
				<ChartContainer
					config={config}
					className="h-[220px] w-full sm:h-[320px]"
				>
					<LineChart data={data} margin={{ left: 8, right: 16, top: 8 }}>
						<CartesianGrid vertical={false} />
						<XAxis
							dataKey="date"
							tickFormatter={(value: string) =>
								parseIsoDate(value).toLocaleDateString(undefined, {
									month: "short",
									day: "numeric",
								})
							}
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
							content={<ChartTooltipContent indicator="line" />}
						/>
						{goal && goalValue !== null ? (
							<ReferenceLine
								y={goalValue}
								stroke="var(--muted-foreground)"
								strokeWidth={1.5}
								strokeDasharray="4 4"
								label={{
									value: `Goal ${goalValue} ${symbol}`,
									position: "insideTopRight",
									fill: "var(--foreground)",
									fontSize: 12,
								}}
							/>
						) : null}
						<Line
							dataKey="weight"
							type="monotone"
							stroke="var(--color-weight)"
							strokeWidth={2}
							dot={(props) => {
								const point = props.payload as ChartPoint;
								if (!point?.photos?.length || !onPhotoDayClick) {
									return <g />;
								}
								return (
									<circle
										cx={props.cx}
										cy={props.cy}
										r={5}
										fill="var(--chart-2)"
										stroke="var(--background)"
										strokeWidth={2}
										className="pointer-events-none"
									/>
								);
							}}
						/>
					</LineChart>
				</ChartContainer>
			</figure>

			{onPhotoDayClick && data.some((point) => point.photos.length > 0) ? (
				<div className="flex flex-wrap items-center gap-2 text-sm">
					<span className="text-muted-foreground">Photo days:</span>
					{data
						.filter((point) => point.photos.length > 0)
						.map((point) => (
							<Button
								key={point.date}
								type="button"
								variant="outline"
								size="sm"
								aria-label={`Open photos from ${point.date}`}
								onClick={() =>
									onPhotoDayClick(point.date, point.photos as PhotoWithUrl[])
								}
							>
								{point.date}
							</Button>
						))}
				</div>
			) : null}
		</div>
	);
}

import { LineChart as LineChartIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Line, LineChart } from "recharts";
import { ChartContainer, ChartTooltip } from "#/components/ui/chart";
import { Switch } from "#/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { PhotoDay } from "#/features/photos/server/photos.repo";
import type { WeightUnit } from "#/features/settings/schemas";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { useMediaQuery } from "#/hooks/use-media-query";
import { formatNumber } from "#/lib/format";
import { m } from "#/paraglide/messages";
import type { ChartPoint } from "../buildSeries";
import { ChartPhotoMarker } from "./ChartPhotoMarker";
import { type RangeKey, useChartModel } from "./useChartModel";
import { WeightChartAxes } from "./WeightChartAxes";
import { WeightChartPhotoDays } from "./WeightChartPhotoDays";
import { WeightTooltipContent } from "./WeightTooltip";

export {
	fillNearestWeight,
	filterByRange,
	getYAxisDomain,
	goalBoundaryDates,
	type RangeKey,
	visibleBoundaryDates,
} from "./useChartModel";

const AVERAGE_PREFERENCE_KEY = "weight-tracker.chart-average";

type WeightChartProps = {
	entries: WeightEntryDto[];
	photoDays: PhotoDay[];
	goal: GoalDto | null;
	goals?: GoalDto[];
	unit: WeightUnit;
	onPhotoDayClick?: (date: string) => void;
};

/**
 * Weight trend chart with a goal line and time range selector.
 *
 * @param props.entries - Weight entries.
 * @param props.photoDays - Days with photos for markers.
 * @param props.goal - The user's active goal, used for the reference line.
 * @param props.goals - Goal history used for phase boundary lines.
 * @param props.unit - The display unit.
 * @param props.onPhotoDayClick - Opens a day's photos when a marker is chosen.
 * @returns The chart card content.
 */
export function WeightChart({
	entries,
	photoDays,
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
	const compact = useMediaQuery("(max-width: 480px)");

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

	const {
		chartDates,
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
	} = useChartModel({
		entries,
		photoDays,
		goal,
		goals,
		unit,
		range,
		showAverage,
	});

	if (entries.length === 0 && photoDays.length === 0) {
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

	const openPhotoDay = (point: ChartPoint) => {
		onPhotoDayClick?.(point.date);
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
					<LineChart
						data={data}
						margin={{
							left: compact ? 0 : 8,
							right: compact ? 8 : 16,
							top: 8,
						}}
					>
						<WeightChartAxes
							chartDates={chartDates}
							boundaryDates={boundaryDates}
							goal={goal}
							goalValue={goalValue}
							yDomain={yDomain}
							symbol={symbol}
							compact={compact}
						/>
						<ChartTooltip
							cursor={false}
							isAnimationActive={!prefersReducedMotion}
							content={
								<WeightTooltipContent unit={symbol} showAverage={showAverage} />
							}
						/>
						<Line
							dataKey="weight"
							type="monotone"
							stroke="var(--color-weight)"
							strokeWidth={2}
							isAnimationActive={!prefersReducedMotion}
							dot={(props) => {
								const point = props.payload as ChartPoint;
								if (point?.photoCount > 0 && onPhotoDayClick) {
									return (
										<ChartPhotoMarker
											point={point}
											cx={props.cx}
											cy={props.cy}
											onActivate={openPhotoDay}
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
				<WeightChartPhotoDays photoPoints={photoPoints} onOpen={openPhotoDay} />
			) : null}
		</div>
	);
}

import { CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";
import type { AxisDomain } from "recharts/types/util/types";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import { formatDate, formatNumber } from "#/lib/format";
import { m } from "#/paraglide/messages";

type WeightChartAxesProps = {
	boundaryDates: string[];
	goal: GoalDto | null;
	goalValue: number | null;
	yDomain: AxisDomain | undefined;
	symbol: string;
	/** Narrow viewports get a tighter axis and a short goal label below the line. */
	compact: boolean;
};

/**
 * Chart grid, date and weight axes, and goal phase reference lines. The unit is
 * kept out of the Y-axis ticks because the title and tooltip already carry it.
 *
 * @param props - Precomputed axes and reference line data.
 * @returns Recharts axis and reference line elements.
 */
export function WeightChartAxes({
	boundaryDates,
	goal,
	goalValue,
	yDomain,
	symbol,
	compact,
}: WeightChartAxesProps) {
	return (
		<>
			<CartesianGrid vertical={false} />
			<XAxis
				dataKey="date"
				tickFormatter={(value: string) => formatDate(value, "short")}
				tickMargin={8}
				minTickGap={24}
			/>
			<YAxis
				width={compact ? 40 : 44}
				domain={yDomain}
				tickFormatter={(value: number) =>
					formatNumber(value, Number.isInteger(value) ? 0 : 1)
				}
				tickMargin={4}
			/>
			{goal && goalValue !== null ? (
				<ReferenceLine
					y={goalValue}
					stroke="var(--muted-foreground)"
					strokeWidth={1.5}
					strokeDasharray="4 4"
					label={{
						value: compact
							? m.goal_line_label_short({ value: formatNumber(goalValue) })
							: m.goal_line_label({
									value: formatNumber(goalValue),
									unit: symbol,
								}),
						position: compact ? "insideBottomRight" : "insideTopRight",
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
		</>
	);
}

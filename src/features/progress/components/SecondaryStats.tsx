import {
	Activity,
	Flame,
	type LucideIcon,
	Minus,
	TrendingDown,
	TrendingUp,
} from "lucide-react";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { WeightUnit } from "#/features/settings/schemas";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { todayIso } from "#/lib/dates";
import { formatNumber } from "#/lib/format";
import { toDisplay, unitSymbol } from "#/lib/units";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages";
import { bmi } from "../bmi";
import { currentWeight, isGoalReached, weeklyTrend } from "../calc";
import { withStartWeight } from "../goal-scale";
import { currentStreak, weeklyConsistency } from "../streak";
import { StatCard } from "./StatCard";

type SecondaryStatsProps = {
	entries: WeightEntryDto[];
	goal: GoalDto | null;
	unit: WeightUnit;
	/** Optional height in centimeters; BMI is hidden when unset. */
	heightCm?: number | null;
	/** Whether to show the logging streak. */
	showStreak?: boolean;
	className?: string;
};

/**
 * Quiet cards for weekly trend, logging streak, and BMI. Two share a row on
 * small screens; on large screens they stack beside the hero card.
 *
 * @param props.entries - The user's weight entries.
 * @param props.goal - The user's goal, if any.
 * @param props.unit - The display unit.
 * @param props.heightCm - Optional height in centimeters for BMI.
 * @param props.showStreak - Whether to show the streak card.
 * @param props.className - Extra classes for the grid.
 * @returns The secondary stats.
 */
export function SecondaryStats({
	entries,
	goal,
	unit,
	heightCm = null,
	showStreak = true,
	className,
}: SecondaryStatsProps) {
	const today = todayIso();
	const current = currentWeight(entries);
	const trend = weeklyTrend(entries, today);
	const trendMagnitude = trend === null ? 0 : toDisplay(Math.abs(trend), unit);
	// A trend that displays as 0.0 is stable, whatever its sign.
	const trendDirection =
		trend === null || trendMagnitude === 0 ? 0 : Math.sign(trend);
	const TrendIcon: LucideIcon | undefined =
		trend === null
			? undefined
			: trendDirection < 0
				? TrendingDown
				: trendDirection > 0
					? TrendingUp
					: Minus;

	const openGoal =
		goal &&
		goal.type !== "MAINTAIN" &&
		current !== null &&
		// Same rule as the weight card: a visible remainder of 0.0 is reached.
		toDisplay(current, unit) !== toDisplay(goal.targetWeightKg, unit) &&
		!isGoalReached(current, withStartWeight(goal, entries))
			? goal
			: null;
	const trendHint =
		openGoal && current !== null && trendDirection !== 0
			? Math.sign(openGoal.targetWeightKg - current) === trendDirection
				? m.on_track()
				: m.off_track()
			: undefined;

	const dates = entries.map((entry) => entry.date);
	const streak =
		showStreak && entries.length >= 2 ? currentStreak(dates, today) : null;
	const bmiResult =
		heightCm && current !== null ? bmi(current, heightCm) : null;
	const bmiCategoryLabel = bmiResult
		? {
				underweight: m.bmi_underweight(),
				normal: m.bmi_normal(),
				overweight: m.bmi_overweight(),
				obese: m.bmi_obese(),
			}[bmiResult.category]
		: null;

	// An odd last card fills its row, so the two-column grid has no hole.
	const fullRow = "col-span-2 lg:col-span-1";
	const trendIsAlone = streak === null && !bmiResult;

	return (
		<div
			className={cn(
				"grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-1",
				className,
			)}
		>
			<StatCard
				className={trendIsAlone ? fullRow : undefined}
				label={m.weekly_trend()}
				icon={TrendIcon}
				muted={trend === null}
				value={
					trend === null
						? m.not_enough_data()
						: trendDirection === 0
							? m.trend_stable()
							: `${trendDirection > 0 ? "+" : "-"}${formatNumber(trendMagnitude)}`
				}
				unit={
					trendDirection === 0
						? undefined
						: m.unit_per_week({ unit: unitSymbol(unit) })
				}
				hint={trendHint}
			/>

			{streak !== null ? (
				<StatCard
					label={m.streak()}
					icon={Flame}
					muted={streak === 0}
					value={
						streak === 0
							? m.streak_fresh_start()
							: streak === 1
								? m.streak_day()
								: m.streak_days({ count: streak })
					}
					hint={m.weekly_consistency({
						count: weeklyConsistency(dates, today),
					})}
				/>
			) : null}

			{bmiResult ? (
				<StatCard
					className={streak !== null ? fullRow : undefined}
					label={m.bmi()}
					icon={Activity}
					value={formatNumber(bmiResult.value)}
					hint={`${bmiCategoryLabel} · ${m.bmi_estimate_note()}`}
				/>
			) : null}
		</div>
	);
}

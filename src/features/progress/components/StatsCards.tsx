import {
	Activity,
	Check,
	Flame,
	Gauge,
	type LucideIcon,
	Minus,
	Scale,
	Target,
	TrendingDown,
	TrendingUp,
} from "lucide-react";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { Progress } from "#/components/ui/progress";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { WeightUnit } from "#/features/settings/schemas";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { daysBetweenIso, todayIso } from "#/lib/dates";
import { formatDate, formatNumber } from "#/lib/format";
import { toDisplay, unitSymbol } from "#/lib/units";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";
import { bmi } from "../bmi";
import {
	currentWeight,
	estimatedGoalDate,
	isGoalReached,
	percentComplete,
	remainingKg,
	weeklyTrend,
} from "../calc";
import { currentStreak, weeklyConsistency } from "../streak";
import { StatCard } from "./StatCard";

type StatsCardsProps = {
	entries: WeightEntryDto[];
	goal: GoalDto | null;
	/** Whether `goal` is known; without it, null would read as "no goal set". */
	goalStatus?: "ready" | "loading" | "error";
	unit: WeightUnit;
	/** Opens the goal form; true starts a new phase after completing the active one. */
	onOpenGoal: (startNew?: boolean) => void;
	/** Starts a maintenance phase at the current weight. */
	onMaintainWeight: (currentKg: number) => void | Promise<void>;
	/** Disables the maintain action while it is saving. */
	maintaining?: boolean;
	/** Optional height in centimeters; BMI is hidden when unset. */
	heightCm?: number | null;
	/** Whether to show the logging streak. */
	showStreak?: boolean;
};

/**
 * Summary cards for current weight, goal, remaining weight, weekly trend, and
 * goal progress.
 *
 * @param props.entries - The user's weight entries.
 * @param props.goal - The user's goal, if any.
 * @param props.goalStatus - Loading state of the goal; defaults to ready.
 * @param props.unit - The display unit.
 * @param props.onOpenGoal - Opens the goal form.
 * @param props.onMaintainWeight - Starts maintaining the current weight.
 * @param props.maintaining - Whether the maintain action is saving.
 * @param props.heightCm - Optional height in centimeters for BMI.
 * @param props.showStreak - Whether to show the streak card.
 * @returns The stats grid.
 */
export function StatsCards({
	entries,
	goal,
	goalStatus = "ready",
	unit,
	onOpenGoal,
	onMaintainWeight,
	maintaining = false,
	heightCm = null,
	showStreak = true,
}: StatsCardsProps) {
	const points = entries.map((entry) => ({
		date: entry.date,
		weightKg: entry.weightKg,
	}));
	const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
	const current = currentWeight(points);
	const previous = sorted.length > 1 ? sorted[sorted.length - 2] : null;
	const oldest = sorted[0];
	const effectiveGoal = goal
		? {
				...goal,
				startWeightKg: goal.startWeightKg ?? oldest?.weightKg ?? null,
			}
		: null;
	const percent =
		current !== null && effectiveGoal
			? percentComplete(current, effectiveGoal)
			: null;
	const remaining =
		current !== null && effectiveGoal
			? remainingKg(current, effectiveGoal)
			: null;
	const today = todayIso();
	const trend = weeklyTrend(points, today);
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
	const showBmi = Boolean(bmiResult && bmiCategoryLabel);
	const dates = entries.map((entry) => entry.date);
	const streak =
		showStreak && entries.length >= 2 ? currentStreak(dates, today) : null;
	const consistency = entries.length >= 2 ? weeklyConsistency(dates, today) : 0;

	const change =
		current !== null && previous ? current - previous.weightKg : null;
	const changeMagnitude =
		change === null ? null : toDisplay(Math.abs(change), unit);

	const daysLeft = goal?.targetDate
		? daysBetweenIso(today, goal.targetDate)
		: null;
	const goalPlaceholder =
		goalStatus === "loading"
			? m.loading()
			: goalStatus === "error"
				? m.goal_unavailable()
				: null;

	const reached =
		current !== null && effectiveGoal
			? isGoalReached(current, effectiveGoal)
			: false;
	const trendMagnitude =
		trend === null ? null : toDisplay(Math.abs(trend), unit);
	// A trend that displays as 0.0 is stable, whatever its sign.
	const trendDirection =
		trend === null || trendMagnitude === 0 ? 0 : Math.sign(trend);
	const eta =
		effectiveGoal && !reached && trendDirection !== 0
			? estimatedGoalDate(points, effectiveGoal, today)
			: null;
	const bandHint =
		goal?.type === "MAINTAIN" && goal.bandKg !== null
			? m.goal_band_display({
					value: formatNumber(toDisplay(goal.bandKg, unit)),
					unit: unitSymbol(unit),
				})
			: null;
	const targetDateHint = goal?.targetDate
		? [
				m.by_date({ date: formatDate(goal.targetDate, "long") }),
				daysLeft !== null && daysLeft >= 0
					? m.days_left({ count: daysLeft })
					: null,
			]
				.filter(Boolean)
				.join(" · ")
		: null;
	const etaHint = eta
		? m.estimated_goal_date({ date: formatDate(eta, "long") })
		: null;
	const goalHint = bandHint;
	const progressHint =
		[targetDateHint, etaHint].filter(Boolean).join(" · ") || undefined;

	const trendText =
		trend === null
			? m.not_enough_data()
			: trendDirection === 0
				? m.trend_stable()
				: m.per_week({
						value: `${trendDirection > 0 ? "+" : "-"}${formatNumber(trendMagnitude ?? 0)} ${unitSymbol(unit)}`,
					});

	const startWeight =
		effectiveGoal?.startWeightKg !== null &&
		effectiveGoal?.startWeightKg !== undefined
			? toDisplay(effectiveGoal.startWeightKg, unit)
			: null;
	const targetWeight = goal ? toDisplay(goal.targetWeightKg, unit) : null;

	const trendTowardGoal =
		trendDirection !== 0 && !reached && effectiveGoal && current !== null
			? effectiveGoal.targetWeightKg < current
				? trendDirection < 0
				: trendDirection > 0
			: null;
	const TrendIcon: LucideIcon | undefined =
		trend === null
			? undefined
			: trendDirection < 0
				? TrendingDown
				: trendDirection > 0
					? TrendingUp
					: Minus;
	const trendHint =
		trendTowardGoal === null || goal?.type === "MAINTAIN"
			? undefined
			: trendTowardGoal
				? m.on_track()
				: m.off_track();

	const percentText =
		percent === null
			? null
			: new Intl.NumberFormat(getLocale(), {
					style: "percent",
					maximumFractionDigits: 0,
				}).format(percent / 100);

	// Keep the lg grid hole-free: cards after the 4-column first row span two
	// columns each, so an odd count makes the last card span the full row.
	const trailingCardCount = 2 + (streak !== null ? 1 : 0) + (showBmi ? 1 : 0);
	const lastCardClass =
		trailingCardCount % 2 === 1 ? "col-span-2 lg:col-span-4" : "col-span-2";

	return (
		<div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
			<StatCard
				className="col-span-2"
				label={m.current_weight()}
				icon={Scale}
				hero
				muted={current === null}
				value={
					current === null
						? m.add_first_weight()
						: formatNumber(toDisplay(current, unit))
				}
				unit={current === null ? undefined : unitSymbol(unit)}
				hint={
					change === null || changeMagnitude === null || changeMagnitude === 0
						? undefined
						: m.since_previous({
								change: `${change > 0 ? "+" : "-"}${formatNumber(changeMagnitude)} ${unitSymbol(unit)}`,
							})
				}
			/>

			<StatCard
				label={m.goal()}
				icon={Target}
				muted={!goal}
				value={
					goal
						? formatNumber(targetWeight ?? 0)
						: (goalPlaceholder ?? m.not_set())
				}
				unit={goal ? unitSymbol(unit) : undefined}
				hint={goalHint}
			/>

			<StatCard
				label={m.remaining()}
				icon={Gauge}
				muted={remaining === null}
				value={
					remaining === null ? "—" : formatNumber(toDisplay(remaining, unit))
				}
				unit={remaining === null ? undefined : unitSymbol(unit)}
				hint={
					reached ? (
						<span className="inline-flex items-center gap-1 text-foreground">
							<Check className="size-4 text-primary" aria-hidden="true" />
							{goal?.type === "MAINTAIN" ? m.goal_in_band() : m.goal_reached()}
						</span>
					) : undefined
				}
			/>

			<StatCard
				className="col-span-2"
				label={m.weekly_trend()}
				icon={TrendIcon}
				muted={trend === null}
				value={trendText}
				hint={trendHint}
			/>

			{streak !== null ? (
				<StatCard
					className="col-span-2"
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
					hint={m.weekly_consistency({ count: consistency })}
				/>
			) : null}

			{showBmi && bmiResult && bmiCategoryLabel ? (
				<StatCard
					className="col-span-2"
					label={m.bmi()}
					icon={Activity}
					value={formatNumber(bmiResult.value)}
					hint={`${bmiCategoryLabel} · ${m.bmi_estimate_note()}`}
				/>
			) : null}

			{goal && percent !== null ? (
				<StatCard
					className={lastCardClass}
					label={m.progress()}
					value={percentText ?? ""}
					hint={progressHint}
				>
					<Progress
						value={percent}
						aria-label={m.progress()}
						aria-valuenow={Math.round(percent)}
					/>
					<div className="flex justify-between gap-2 pt-1 text-xs text-muted-foreground">
						<span>
							{m.progress_start_label({
								value: startWeight === null ? "—" : formatNumber(startWeight),
								unit: unitSymbol(unit),
							})}
						</span>
						<span>
							{m.progress_target_label({
								value: formatNumber(targetWeight ?? 0),
								unit: unitSymbol(unit),
							})}
						</span>
					</div>
					{reached && current !== null && goal.type !== "MAINTAIN" ? (
						<div className="space-y-2 rounded-md border bg-muted/50 p-3 pt-3">
							<div className="flex flex-wrap gap-2">
								<Button
									type="button"
									size="sm"
									onClick={() => onOpenGoal(true)}
								>
									{m.set_new_goal()}
								</Button>
								<Button
									type="button"
									size="sm"
									variant="outline"
									disabled={maintaining}
									onClick={() => void onMaintainWeight(current)}
								>
									{maintaining ? m.saving() : m.maintain_weight()}
								</Button>
							</div>
						</div>
					) : null}
				</StatCard>
			) : goal ? null : goalPlaceholder ? (
				<StatCard
					className={lastCardClass}
					label={m.progress()}
					muted
					value={goalPlaceholder}
				/>
			) : (
				<Card className={cn(lastCardClass, "border-dashed")}>
					<CardContent className="flex flex-wrap items-center justify-between gap-3">
						<p className="text-sm text-muted-foreground">
							{m.set_goal_prompt()}
						</p>
						<Button type="button" size="sm" onClick={() => onOpenGoal()}>
							{m.set_goal_action()}
						</Button>
					</CardContent>
				</Card>
			)}
		</div>
	);
}

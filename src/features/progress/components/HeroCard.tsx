import { Check, Scale, Target } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { movingAverage } from "#/features/chart/smooth";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { WeightUnit } from "#/features/settings/schemas";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { daysBetweenIso, todayIso } from "#/lib/dates";
import { formatDate, formatNumber } from "#/lib/format";
import { formatWeight, toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { estimatedGoalDate, isGoalReached, weeklyTrend } from "../calc";
import {
	buildGoalScale,
	type GoalScaleModel,
	withStartWeight,
} from "../goal-scale";
import { GoalScale } from "./GoalScale";

/** An entry older than this gets its date shown. */
const STALE_AFTER_DAYS = 7;
/** Estimates further away than this are too uncertain for a date. */
const MAX_ETA_DAYS = 365;

type HeroCardProps = {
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
	className?: string;
};

/**
 * Says in one sentence where the current weight stands. Uses the displayed
 * values, so the sentence always adds up with the scale.
 *
 * @param model - The scale.
 * @param reached - Whether the goal is reached.
 * @param unit - The display unit.
 * @returns The localized sentence.
 */
function goalSentence(
	model: GoalScaleModel,
	reached: boolean,
	unit: WeightUnit,
): string {
	const distance = (from: number, to: number) =>
		`${formatNumber(Math.abs(from - to))} ${unitSymbol(unit)}`;
	const { current, goal, start, band, covered } = model;

	if (band) {
		if (reached) return m.goal_in_band();
		return current > band.to
			? m.hero_above_band({ value: distance(current, band.to) })
			: m.hero_below_band({ value: distance(current, band.from) });
	}
	if (reached) return m.goal_reached();

	const left = distance(current, goal);
	if (start === null || current === start) return m.hero_left({ left });
	if (covered) {
		return m.hero_done_left({ done: distance(start, current), left });
	}
	const value = distance(current, start);
	return current > start
		? m.hero_above_start({ value, left })
		: m.hero_below_start({ value, left });
}

/**
 * Checks whether the goal is reached, both as stored and as displayed, so the
 * card never asks for the last "0.0 kg".
 *
 * @param currentKg - Current weight in kilograms.
 * @param goal - The user's goal.
 * @param model - The scale for that goal.
 * @returns True when nothing visible remains.
 */
function isReachedOnScale(
	currentKg: number,
	goal: GoalDto,
	model: GoalScaleModel,
): boolean {
	if (isGoalReached(currentKg, goal)) return true;
	return model.band
		? model.current >= model.band.from && model.current <= model.band.to
		: model.current === model.goal;
}

/**
 * Answers "where do I stand?": current weight, a scale between start and goal,
 * and one sentence about the distance left.
 *
 * @param props.entries - The user's weight entries.
 * @param props.goal - The user's goal, if any.
 * @param props.goalStatus - Loading state of the goal; defaults to ready.
 * @param props.unit - The display unit.
 * @param props.onOpenGoal - Opens the goal form.
 * @param props.onMaintainWeight - Starts maintaining the current weight.
 * @param props.maintaining - Whether the maintain action is saving.
 * @param props.className - Extra classes for the card.
 * @returns The hero card.
 */
export function HeroCard({
	entries,
	goal,
	goalStatus = "ready",
	unit,
	onOpenGoal,
	onMaintainWeight,
	maintaining = false,
	className,
}: HeroCardProps) {
	const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
	const latest = sorted.at(-1);
	const previous = sorted.at(-2);
	const today = todayIso();

	const change = latest && previous ? latest.weightKg - previous.weightKg : 0;
	const changeMagnitude = toDisplay(Math.abs(change), unit);
	const average = movingAverage(sorted).at(-1) ?? null;
	const isStale =
		latest !== undefined &&
		daysBetweenIso(latest.date, today) > STALE_AFTER_DAYS;

	let status: ReactNode;
	if (goal && latest) {
		const currentKg = latest.weightKg;
		const effectiveGoal = withStartWeight(goal, sorted);
		const model = buildGoalScale(currentKg, effectiveGoal, unit);
		const reached = isReachedOnScale(currentKg, effectiveGoal, model);
		const isMaintain = goal.type === "MAINTAIN";

		// A trend that displays as 0.0 is stable and gives no estimate.
		const trend = weeklyTrend(sorted, today);
		const hasTrend = trend !== null && toDisplay(Math.abs(trend), unit) !== 0;
		const eta =
			hasTrend && !reached && !isMaintain
				? estimatedGoalDate(sorted, effectiveGoal, today)
				: null;
		const daysLeft = goal.targetDate
			? daysBetweenIso(today, goal.targetDate)
			: null;

		status = (
			<>
				<GoalScale model={model} unit={unit} />
				<div className="space-y-1 text-sm text-muted-foreground">
					<p>
						<span className="font-semibold text-foreground">
							{reached ? (
								<Check
									className="mr-1 inline size-4 align-text-bottom text-primary"
									aria-hidden="true"
								/>
							) : null}
							{goalSentence(model, reached, unit)}
						</span>
						{eta ? (
							<>
								{" "}
								<span>
									{daysBetweenIso(today, eta) > MAX_ETA_DAYS
										? m.hero_eta_far()
										: m.hero_eta({ date: formatDate(eta, "long") })}
								</span>
							</>
						) : null}
					</p>
					{goal.targetDate ? (
						<p>
							{`${m.goal()} ${m.by_date({ date: formatDate(goal.targetDate, "long") })}.`}
							{!reached && daysLeft !== null && daysLeft >= 0
								? ` ${m.days_left({ count: daysLeft })}.`
								: null}
						</p>
					) : null}
				</div>
				{reached && !isMaintain ? (
					<div className="flex flex-wrap gap-2">
						<Button type="button" size="sm" onClick={() => onOpenGoal(true)}>
							{m.set_new_goal()}
						</Button>
						<Button
							type="button"
							size="sm"
							variant="outline"
							disabled={maintaining}
							onClick={() => void onMaintainWeight(currentKg)}
						>
							{maintaining ? m.saving() : m.maintain_weight()}
						</Button>
					</div>
				) : null}
			</>
		);
	} else if (goalStatus === "loading") {
		// Reserves the height of the scale and its sentence.
		status = (
			<p className="flex min-h-34 lg:min-h-29 items-end text-sm text-muted-foreground">
				{m.loading()}
			</p>
		);
	} else if (goalStatus === "error") {
		status = (
			<p className="text-sm text-muted-foreground">
				{m.goal()}: {m.goal_unavailable()}
			</p>
		);
	} else if (!goal) {
		status = (
			<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
				<p className="text-sm text-muted-foreground">{m.set_goal_prompt()}</p>
				<Button type="button" size="sm" onClick={() => onOpenGoal()}>
					{m.set_goal_action()}
				</Button>
			</div>
		);
	}

	return (
		<Card className={className}>
			<CardContent className="flex flex-1 flex-col justify-between gap-5">
				{/* Below 390 px the button only shares the label's row, which leaves
				    the weight the full width. */}
				<div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
					<p className="flex items-center gap-2 self-start text-sm font-medium text-muted-foreground sm:col-span-2">
						<Scale className="size-4 shrink-0" aria-hidden="true" />
						{m.current_weight()}
					</p>
					<div className="col-span-2 row-start-2 mt-2 min-[390px]:col-span-1 sm:col-start-1">
						{latest ? (
							<p className="text-5xl leading-none font-semibold tabular-nums lg:text-6xl">
								{formatNumber(toDisplay(latest.weightKg, unit))}
								<span className="ml-1.5 text-base font-normal text-muted-foreground">
									{unitSymbol(unit)}
								</span>
							</p>
						) : (
							<p className="font-medium text-muted-foreground">
								{m.add_first_weight()}
							</p>
						)}
					</div>
					<div className="col-span-2 mt-2 space-y-0.5 text-sm text-muted-foreground sm:col-span-1 sm:col-start-2 sm:row-start-2 sm:ml-6 sm:self-end">
						{changeMagnitude === 0 ? null : (
							<p>
								{m.since_previous({
									change: `${change > 0 ? "+" : "-"}${formatNumber(changeMagnitude)} ${unitSymbol(unit)}`,
								})}
							</p>
						)}
						{average === null ? null : (
							<p>{m.hero_average({ value: formatWeight(average, unit) })}</p>
						)}
						{latest && isStale ? (
							<p>{m.hero_as_of({ date: formatDate(latest.date) })}</p>
						) : null}
					</div>
					{/* Last in the DOM, so the weight is read before the action. */}
					{goal && latest ? (
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="col-start-2 row-start-1 self-start min-[390px]:row-end-3 sm:col-start-3"
							onClick={() => onOpenGoal()}
						>
							<Target className="size-4" aria-hidden="true" />
							{m.edit_goal()}
						</Button>
					) : null}
				</div>
				{status}
			</CardContent>
		</Card>
	);
}

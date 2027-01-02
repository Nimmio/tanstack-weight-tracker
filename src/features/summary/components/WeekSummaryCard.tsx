import { X } from "lucide-react";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { WeightUnit } from "#/features/settings/schemas";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { todayIso } from "#/lib/dates";
import { formatDate, formatNumber } from "#/lib/format";
import { formatWeight, toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { lastWeekStart, weekSummary } from "../week";
import {
	dismissWeekSummary,
	useWeekSummaryDismissed,
} from "./useWeekSummaryDismissed";

type WeekSummaryCardProps = {
	entries: WeightEntryDto[];
	goal: GoalDto | null;
	unit: WeightUnit;
	/** Whether to mention the logging streak. */
	showStreak?: boolean;
	/** Today's plain date, injectable for tests. */
	today?: string;
};

/**
 * "Last week" dashboard card with weight change, average, entries, streak, and
 * goal progress. Hidden for empty weeks and after dismissal for that week.
 *
 * @param props.entries - Weight entries.
 * @param props.goal - The user's goal, if any.
 * @param props.unit - Display unit.
 * @param props.showStreak - Whether to mention the streak.
 * @param props.today - Today's plain date for deterministic tests.
 * @returns The summary card, or null when hidden.
 */
export function WeekSummaryCard({
	entries,
	goal,
	unit,
	showStreak = true,
	today = todayIso(),
}: WeekSummaryCardProps) {
	const weekStart = lastWeekStart(today);
	const summary = weekSummary(entries, goal, weekStart);
	const dismissed = useWeekSummaryDismissed(weekStart);

	if (!summary || dismissed) return null;

	const dismiss = () => {
		dismissWeekSummary(weekStart);
	};

	const symbol = unitSymbol(unit);
	const changeMagnitude = toDisplay(Math.abs(summary.changeKg), unit);
	const changeSign =
		summary.changeKg > 0 ? "+" : summary.changeKg < 0 ? "-" : "";
	const changeText = `${changeSign}${formatNumber(changeMagnitude)} ${symbol}`;
	const entriesText =
		summary.entriesLogged === 1
			? m.week_summary_entry()
			: m.week_summary_entries({ count: summary.entriesLogged });
	const streakText =
		summary.streak === 1
			? m.week_summary_streak_one()
			: m.week_summary_streak({ count: summary.streak });

	return (
		<Card>
			<CardContent className="space-y-2">
				<div className="flex flex-wrap items-start justify-between gap-2">
					<div>
						<h2 className="font-medium">{m.week_summary_title()}</h2>
						<p className="text-xs text-muted-foreground">
							{formatDate(summary.weekStart, "medium")} –{" "}
							{formatDate(summary.weekEnd, "medium")}
						</p>
					</div>
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="-mt-2 -mr-2"
						aria-label={m.week_summary_dismiss()}
						onClick={dismiss}
					>
						<X className="size-4" aria-hidden="true" />
					</Button>
				</div>
				<p className="text-sm">
					{m.week_summary_from_to({
						start: formatWeight(summary.startWeightKg, unit),
						end: formatWeight(summary.endWeightKg, unit),
					})}
				</p>
				<p className="text-sm text-muted-foreground">
					{m.week_summary_change({ change: changeText })} ·{" "}
					{m.week_summary_average({
						average: formatWeight(summary.averageKg, unit),
					})}{" "}
					· {entriesText}
					{showStreak && summary.streak > 0 ? ` · ${streakText}` : ""}
				</p>
				{summary.goalProgress !== null ? (
					<p className="text-sm text-muted-foreground">
						{m.week_summary_goal_progress({
							percent: Math.round(summary.goalProgress),
						})}
					</p>
				) : null}
			</CardContent>
		</Card>
	);
}

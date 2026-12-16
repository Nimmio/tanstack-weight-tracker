import { useEffect, useState } from "react";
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

const DISMISS_KEY_PREFIX = "weight-tracker.week-summary.";

type WeekSummaryCardProps = {
	entries: WeightEntryDto[];
	goal: GoalDto | null;
	unit: WeightUnit;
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
 * @param props.today - Today's plain date for deterministic tests.
 * @returns The summary card, or null when hidden.
 */
export function WeekSummaryCard({
	entries,
	goal,
	unit,
	today = todayIso(),
}: WeekSummaryCardProps) {
	const weekStart = lastWeekStart(today);
	const summary = weekSummary(entries, goal, weekStart);
	const [dismissed, setDismissed] = useState(false);

	useEffect(() => {
		try {
			if (
				window.localStorage.getItem(`${DISMISS_KEY_PREFIX}${weekStart}`) === "1"
			) {
				setDismissed(true);
			}
		} catch {
			// Storage may be unavailable; keep the card visible.
		}
	}, [weekStart]);

	if (!summary || dismissed) return null;

	const dismiss = () => {
		setDismissed(true);
		try {
			window.localStorage.setItem(`${DISMISS_KEY_PREFIX}${weekStart}`, "1");
		} catch {
			// Ignore storage failures; dismissal still applies for this session.
		}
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
			<CardContent className="space-y-3 pt-6">
				<div className="flex flex-wrap items-start justify-between gap-2">
					<div>
						<p className="font-medium">{m.week_summary_title()}</p>
						<p className="text-xs text-muted-foreground">
							{formatDate(summary.weekStart, "medium")} –{" "}
							{formatDate(summary.weekEnd, "medium")}
						</p>
					</div>
					<Button type="button" variant="ghost" size="sm" onClick={dismiss}>
						{m.week_summary_dismiss()}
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
					{summary.streak > 0 ? ` · ${streakText}` : ""}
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

import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { Progress } from "#/components/ui/progress";
import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { WeightUnit } from "#/features/settings/schemas";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { formatWeight, toDisplay, unitSymbol } from "#/lib/units";
import {
	currentWeight,
	percentComplete,
	remainingKg,
	weeklyTrend,
} from "../calc";

type StatsCardsProps = {
	entries: WeightEntryDto[];
	goal: GoalDto | null;
	unit: WeightUnit;
};

/**
 * Summary cards for current weight, goal, remaining weight, completion, and
 * weekly trend.
 *
 * @param props.entries - The user's weight entries.
 * @param props.goal - The user's goal, if any.
 * @param props.unit - The display unit.
 * @returns The stats grid.
 */
export function StatsCards({ entries, goal, unit }: StatsCardsProps) {
	const points = entries.map((entry) => ({
		date: entry.date,
		weightKg: entry.weightKg,
	}));
	const current = currentWeight(points);
	const oldest = [...points].sort((a, b) => a.date.localeCompare(b.date))[0];
	const effectiveGoal = goal
		? {
				...goal,
				startWeightKg: goal.startWeightKg ?? oldest?.weightKg ?? null,
			}
		: null;
	const percent =
		current !== null && effectiveGoal
			? percentComplete(current, effectiveGoal)
			: 0;
	const remaining =
		current !== null && effectiveGoal
			? remainingKg(current, effectiveGoal)
			: null;
	const trend = weeklyTrend(points);

	const trendText =
		trend === null
			? "Not enough data"
			: `${trend > 0 ? "+" : trend < 0 ? "-" : ""}${toDisplay(Math.abs(trend), unit).toFixed(1)} ${unitSymbol(unit)}/week`;

	return (
		<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			<Card>
				<CardHeader>
					<CardTitle className="text-sm font-medium text-muted-foreground">
						Current weight
					</CardTitle>
				</CardHeader>
				<CardContent>
					<p className="text-2xl font-semibold">
						{current === null ? "No entries" : formatWeight(current, unit)}
					</p>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-sm font-medium text-muted-foreground">
						Goal
					</CardTitle>
				</CardHeader>
				<CardContent>
					<p className="text-2xl font-semibold">
						{goal ? formatWeight(goal.targetWeightKg, unit) : "Not set"}
					</p>
					{goal?.targetDate ? (
						<p className="text-sm text-muted-foreground">
							by {goal.targetDate}
						</p>
					) : null}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-sm font-medium text-muted-foreground">
						Remaining
					</CardTitle>
				</CardHeader>
				<CardContent>
					<p className="text-2xl font-semibold">
						{remaining === null ? "—" : formatWeight(remaining, unit)}
					</p>
				</CardContent>
			</Card>

			<Card className="sm:col-span-2">
				<CardHeader>
					<CardTitle className="text-sm font-medium text-muted-foreground">
						Progress
					</CardTitle>
				</CardHeader>
				<CardContent className="space-y-2">
					<p className="text-2xl font-semibold">{percent.toFixed(0)}%</p>
					<Progress
						value={percent}
						aria-label="Goal progress"
						aria-valuenow={Math.round(percent)}
					/>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-sm font-medium text-muted-foreground">
						Weekly trend
					</CardTitle>
				</CardHeader>
				<CardContent>
					<p className="text-2xl font-semibold">{trendText}</p>
				</CardContent>
			</Card>
		</div>
	);
}

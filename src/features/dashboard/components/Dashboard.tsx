import { Link } from "@tanstack/react-router";
import { Target } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { openAddPhotoDialog } from "#/components/AddMenu";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { PhotoDayDialog } from "#/features/chart/components/PhotoDayDialog";
import { GoalDialog } from "#/features/goal/components/GoalDialog";
import { useGoal, useGoals, useStartNewGoal } from "#/features/goal/queries";
import { usePhotoDays } from "#/features/photos/day-queries";
import { HeroCard } from "#/features/progress/components/HeroCard";
import { NextStepsCard } from "#/features/progress/components/NextStepsCard";
import { SecondaryStats } from "#/features/progress/components/SecondaryStats";
import { WelcomeCard } from "#/features/progress/components/WelcomeCard";
import { useSettings, useWeightUnit } from "#/features/settings/queries";
import type { WeightUnit } from "#/features/settings/schemas";
import { visibleSections } from "#/features/settings/visible-sections";
import { WeekSummaryCard } from "#/features/summary/components/WeekSummaryCard";
import { computeChanges } from "#/features/weights/changes";
import { WeightTable } from "#/features/weights/components/WeightTable";
import { useWeights } from "#/features/weights/queries";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { authClient } from "#/lib/auth-client";
import { m } from "#/paraglide/messages";
import { greetingName } from "../greeting";
import { useRecentPhotos } from "../hooks/useRecentPhotos";
import { DashboardSkeleton } from "./DashboardSkeleton";
import { LazyWeightChart } from "./LazyWeightChart";
import { QueryErrorAlert } from "./QueryErrorAlert";
import { RecentPhotosCard } from "./RecentPhotosCard";

const MAX_RECENT_ENTRIES = 5;

/**
 * Recent-entries section kept as its own component so both derived lists can
 * use hooks without running them after the dashboard's early returns.
 *
 * @param props.entries - All weight entries, newest first.
 * @param props.unit - Display unit.
 * @returns The recent-entries section.
 */
function RecentEntries({
	entries,
	unit,
}: {
	entries: WeightEntryDto[];
	unit: WeightUnit;
}) {
	const visibleEntries = useMemo(
		() => entries.slice(0, MAX_RECENT_ENTRIES),
		[entries],
	);
	const changes = useMemo(() => computeChanges(entries), [entries]);

	return (
		<section className="space-y-3 pt-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className="text-lg font-semibold">{m.recent_entries()}</h2>
				<div className="flex items-center gap-2">
					<span className="text-sm text-muted-foreground">
						{m.showing_count({
							shown: visibleEntries.length,
							total: entries.length,
						})}
					</span>
					<Link to="/history" className="text-sm font-medium underline">
						{m.view_all()}
					</Link>
				</div>
			</div>
			<WeightTable entries={visibleEntries} unit={unit} changes={changes} />
		</section>
	);
}

type DashboardProps = {
	/** Whether the server can send email, which reminders depend on. */
	emailConfigured?: boolean;
};

/**
 * Authenticated dashboard with stats, chart, recent entries, and recent photos.
 *
 * @param props.emailConfigured - Whether the server can send email.
 * @returns The dashboard content.
 */
export function Dashboard({ emailConfigured = false }: DashboardProps) {
	const weights = useWeights();
	const goal = useGoal();
	const goals = useGoals();
	const startNewGoal = useStartNewGoal();
	const photoDays = usePhotoDays();
	const recentPhotos = useRecentPhotos();
	const unit = useWeightUnit();
	const settings = useSettings();
	const sections = visibleSections(settings.data);
	const {
		data: session,
		error: sessionError,
		refetch: refetchSession,
	} = authClient.useSession();
	const [goalOpen, setGoalOpen] = useState(false);
	const [goalStartNew, setGoalStartNew] = useState(false);
	const [photoDay, setPhotoDay] = useState<string | null>(null);

	const isRetrying = Boolean(
		weights.isFetching ||
			goal.isFetching ||
			goals.isFetching ||
			settings.isFetching,
	);

	const refetchAll = () => {
		void Promise.allSettled([
			weights.refetch(),
			goal.refetch(),
			goals.refetch(),
			settings.refetch(),
		]);
	};

	// Only a missing weight list blocks the dashboard; a failed background
	// refresh keeps the loaded entries. Goal, goal history, photos, and settings
	// render inline states so one failure cannot hide the rest.
	if (weights.isError && !weights.data) {
		return <QueryErrorAlert onRetry={refetchAll} retrying={isRetrying} />;
	}

	// Without a session the queries stay disabled, so nothing would ever load.
	if (sessionError && !session) {
		return <QueryErrorAlert onRetry={() => void refetchSession()} />;
	}

	// The session is unknown during SSR and hydration, which leaves the query
	// disabled and not "loading". Missing data must not look like no entries.
	if (!weights.data) {
		return <DashboardSkeleton />;
	}

	const entries = weights.data;
	const hasEntries = entries.length > 0;
	const goalData = goal.data ?? null;
	const goalHistory = goals.data ?? [];
	// Treat an unresolved goal query as "has goal" so the onboarding card does
	// not flash before the answer arrives, then disappear again.
	const goalResolved = goal.data !== undefined;
	const inlineError =
		weights.isError || goal.isError || goals.isError || settings.isError;

	const greeting = greetingName(session?.user.name);

	// Saving from an empty form would overwrite a goal that failed to load, so
	// the form only opens once it is known whether a goal exists.
	const openGoal = (startNew = false) => {
		if (!goalResolved) {
			toast.error(m.query_error());
			void goal.refetch();
			return;
		}
		setGoalStartNew(startNew);
		setGoalOpen(true);
	};

	const maintainWeight = async (weightKg: number) => {
		if (!goalData) {
			return;
		}
		try {
			// A new phase keeps the reached goal in the history.
			await startNewGoal.mutateAsync({
				targetWeightKg: weightKg,
				startWeightKg: weightKg,
				targetDate: null,
				// Without a type the server would store a weight-loss goal.
				type: "MAINTAIN",
				// The server applies its default band.
				bandKg: null,
			});
			toast.success(m.goal_saved());
		} catch {
			toast.error(m.unable_save());
		}
	};

	return (
		<div className="space-y-3 sm:space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3 pb-2">
				<h1 className="display-title text-3xl font-bold text-foreground">
					{greeting ? m.greeting({ name: greeting }) : m.your_progress()}
				</h1>
				{/* With a weight, the goal button lives in the hero card. */}
				{hasEntries ? null : (
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={!goalResolved}
						onClick={() => openGoal()}
					>
						<Target className="size-4" aria-hidden="true" />
						{goalData ? m.edit_goal() : goalResolved ? m.set_goal() : m.goal()}
					</Button>
				)}
			</div>

			{inlineError ? (
				<QueryErrorAlert compact onRetry={refetchAll} retrying={isRetrying} />
			) : null}

			{hasEntries ? (
				<NextStepsCard
					entryCount={entries.length}
					hasGoal={goalResolved ? Boolean(goalData) : true}
					showHeightStep={sections.showBmi}
					showReminderStep={emailConfigured}
				/>
			) : (
				<WelcomeCard />
			)}

			{/* The chart follows the hero card in reading order; large screens place
			    the secondary stats beside the hero card instead. */}
			<div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-4">
				{hasEntries ? (
					<section
						aria-labelledby="dashboard-stats-heading"
						className="flex min-w-0 flex-col lg:col-span-3"
					>
						<h2 id="dashboard-stats-heading" className="sr-only">
							{m.progress()}
						</h2>
						<HeroCard
							className="flex-1"
							entries={entries}
							goal={goalData}
							goalStatus={
								goalResolved ? "ready" : goal.isError ? "error" : "loading"
							}
							unit={unit}
							onOpenGoal={openGoal}
							onMaintainWeight={maintainWeight}
							maintaining={startNewGoal.isPending}
						/>
					</section>
				) : null}

				<section
					aria-labelledby="dashboard-chart-heading"
					className="min-w-0 lg:col-span-4"
				>
					<h2 id="dashboard-chart-heading" className="sr-only">
						{m.weight_trend()}
					</h2>
					<Card>
						<CardContent className="space-y-3">
							<LazyWeightChart
								entries={entries}
								photoDays={photoDays.data ?? []}
								goal={goalData}
								goals={goalHistory}
								unit={unit}
								onPhotoDayClick={setPhotoDay}
							/>
							{photoDays.isError && !photoDays.data ? (
								<QueryErrorAlert
									compact
									message={m.photo_days_error()}
									onRetry={() => void photoDays.refetch()}
									retrying={photoDays.isFetching}
								/>
							) : null}
						</CardContent>
					</Card>
				</section>

				{hasEntries ? (
					<SecondaryStats
						className="lg:col-start-4 lg:row-start-1"
						entries={entries}
						goal={goalData}
						unit={unit}
						heightCm={
							sections.showBmi ? (settings.data?.heightCm ?? null) : null
						}
						showStreak={sections.showStreak}
					/>
				) : null}
			</div>

			{sections.showWeekSummary ? (
				<WeekSummaryCard
					entries={entries}
					goal={goalData}
					unit={unit}
					showStreak={sections.showStreak}
				/>
			) : null}

			{hasEntries ? <RecentEntries entries={entries} unit={unit} /> : null}

			<RecentPhotosCard
				photos={recentPhotos.data?.items ?? []}
				isLoading={recentPhotos.isLoading}
				isError={recentPhotos.isError && !recentPhotos.data}
				isFetching={recentPhotos.isFetching}
				onRetry={() => void recentPhotos.refetch()}
				onOpenDay={setPhotoDay}
				onAddPhoto={openAddPhotoDialog}
			/>

			<GoalDialog
				open={goalOpen}
				onOpenChange={setGoalOpen}
				startNew={goalStartNew}
			/>
			<PhotoDayDialog
				date={photoDay}
				onOpenChange={(open) => !open && setPhotoDay(null)}
			/>
		</div>
	);
}

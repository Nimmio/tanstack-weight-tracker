import { Link } from "@tanstack/react-router";
import { Target } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { openAddPhotoDialog } from "#/components/AddMenu";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { PhotoDayDialog } from "#/features/chart/components/PhotoDayDialog";
import { GoalDialog } from "#/features/goal/components/GoalDialog";
import { useGoal, useGoals, useUpsertGoal } from "#/features/goal/queries";
import { usePhotos } from "#/features/photos/queries";
import type { PhotoWithUrl } from "#/features/photos/server/photos.service";
import { NextStepsCard } from "#/features/progress/components/NextStepsCard";
import { StatsCards } from "#/features/progress/components/StatsCards";
import { WelcomeCard } from "#/features/progress/components/WelcomeCard";
import { useSettings, useWeightUnit } from "#/features/settings/queries";
import type { WeightUnit } from "#/features/settings/schemas";
import { WeekSummaryCard } from "#/features/summary/components/WeekSummaryCard";
import { computeChanges } from "#/features/weights/changes";
import { WeightTable } from "#/features/weights/components/WeightTable";
import { useWeights } from "#/features/weights/queries";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { authClient } from "#/lib/auth-client";
import { m } from "#/paraglide/messages";
import { greetingName } from "../greeting";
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
		<section className="space-y-3">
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

/**
 * Authenticated dashboard with stats, chart, recent entries, and recent photos.
 *
 * @returns The dashboard content.
 */
export function Dashboard() {
	const weights = useWeights();
	const goal = useGoal();
	const goals = useGoals();
	const upsertGoal = useUpsertGoal();
	const photos = usePhotos();
	const unit = useWeightUnit();
	const settings = useSettings();
	const { data: session } = authClient.useSession();
	const [goalOpen, setGoalOpen] = useState(false);
	const [goalStartNew, setGoalStartNew] = useState(false);
	const [photoDay, setPhotoDay] = useState<{
		date: string;
		photos: PhotoWithUrl[];
	} | null>(null);

	const isRetrying = Boolean(
		weights.isFetching ||
			goal.isFetching ||
			goals.isFetching ||
			settings.isFetching ||
			photos.isFetching,
	);

	const refetchAll = () => {
		void Promise.allSettled([
			weights.refetch(),
			goal.refetch(),
			goals.refetch(),
			settings.refetch(),
			photos.refetch(),
		]);
	};

	// Only the core weight query blocks the dashboard; goal, goal history,
	// photos, and settings render inline states so one failure cannot hide the
	// welcome card or the add-weight flow.
	if (weights.isError) {
		return <QueryErrorAlert onRetry={refetchAll} retrying={isRetrying} />;
	}

	if (weights.isLoading) {
		return <DashboardSkeleton />;
	}

	const entries = weights.data ?? [];
	const photoList = photos.data ?? [];
	const goalData = goal.data ?? null;
	const goalHistory = goals.data ?? [];
	// Treat an unresolved goal query as "has goal" so the onboarding card does
	// not flash before the answer arrives, then disappear again.
	const goalResolved = !goal.isLoading && !goal.isError;
	const secondaryError = goal.isError || goals.isError || settings.isError;
	const secondaryFetching = Boolean(
		goal.isFetching || goals.isFetching || settings.isFetching,
	);

	const retrySecondary = () => {
		void Promise.allSettled([
			goal.refetch(),
			goals.refetch(),
			settings.refetch(),
		]);
	};

	const greeting = greetingName(session?.user.name);

	const openDay = (date: string) => {
		setPhotoDay({
			date,
			photos: photoList.filter((photo) => photo.takenOn === date),
		});
	};

	const maintainWeight = async (weightKg: number) => {
		if (!goalData) {
			return;
		}
		try {
			await upsertGoal.mutateAsync({
				targetWeightKg: weightKg,
				startWeightKg: goalData.startWeightKg,
				targetDate: goalData.targetDate,
			});
			toast.success(m.goal_saved());
		} catch {
			toast.error(m.unable_save());
		}
	};

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h1 className="display-title text-3xl font-bold text-foreground">
					{greeting ? m.greeting({ name: greeting }) : m.your_progress()}
				</h1>
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={goal.isLoading}
					onClick={() => {
						setGoalStartNew(false);
						setGoalOpen(true);
					}}
				>
					<Target className="size-4" aria-hidden="true" />
					{goalData ? m.edit_goal() : m.set_goal()}
				</Button>
			</div>

			{secondaryError ? (
				<QueryErrorAlert
					compact
					onRetry={retrySecondary}
					retrying={secondaryFetching}
				/>
			) : null}

			{entries.length === 0 ? (
				<WelcomeCard />
			) : (
				<>
					<NextStepsCard
						entryCount={entries.length}
						hasGoal={goalResolved ? Boolean(goalData) : true}
						onOpenGoal={() => {
							setGoalStartNew(false);
							setGoalOpen(true);
						}}
					/>
					<section aria-labelledby="dashboard-stats-heading">
						<h2 id="dashboard-stats-heading" className="sr-only">
							{m.progress()}
						</h2>
						<StatsCards
							entries={entries}
							goal={goalData}
							unit={unit}
							onOpenGoal={(startNew) => {
								setGoalStartNew(Boolean(startNew));
								setGoalOpen(true);
							}}
							onMaintainWeight={maintainWeight}
							maintaining={upsertGoal.isPending}
							heightCm={settings.data?.heightCm ?? null}
						/>
					</section>
				</>
			)}

			<section aria-labelledby="dashboard-chart-heading">
				<h2 id="dashboard-chart-heading" className="sr-only">
					{m.weight_trend()}
				</h2>
				<Card>
					<CardContent className="pt-6">
						<LazyWeightChart
							entries={entries}
							photos={photoList}
							goal={goalData}
							goals={goalHistory}
							unit={unit}
							onPhotoDayClick={(date, dayPhotos) =>
								setPhotoDay({ date, photos: dayPhotos })
							}
						/>
					</CardContent>
				</Card>
			</section>

			<WeekSummaryCard entries={entries} goal={goalData} unit={unit} />

			{entries.length > 0 ? (
				<RecentEntries entries={entries} unit={unit} />
			) : null}

			<RecentPhotosCard
				photos={photoList}
				isLoading={photos.isLoading}
				isError={photos.isError}
				isFetching={Boolean(photos.isFetching)}
				onRetry={() => void photos.refetch()}
				onOpenDay={openDay}
				onAddPhoto={openAddPhotoDialog}
			/>

			<GoalDialog
				open={goalOpen}
				onOpenChange={setGoalOpen}
				startNew={goalStartNew}
			/>
			<PhotoDayDialog
				date={photoDay?.date ?? null}
				photos={photoDay?.photos ?? []}
				onOpenChange={(open) => !open && setPhotoDay(null)}
			/>
		</div>
	);
}

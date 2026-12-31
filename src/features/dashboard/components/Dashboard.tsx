import { Link } from "@tanstack/react-router";
import { Target } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { PhotoDayDialog } from "#/features/chart/components/PhotoDayDialog";
import { GoalDialog } from "#/features/goal/components/GoalDialog";
import { useGoal, useGoals, useUpsertGoal } from "#/features/goal/queries";
import { AddPhotoDialog } from "#/features/photos/components/AddPhotoDialog";
import { usePhotos } from "#/features/photos/queries";
import type { PhotoWithUrl } from "#/features/photos/server/photos.service";
import { StatsCards } from "#/features/progress/components/StatsCards";
import { WelcomeCard } from "#/features/progress/components/WelcomeCard";
import { useSettings, useWeightUnit } from "#/features/settings/queries";
import { WeekSummaryCard } from "#/features/summary/components/WeekSummaryCard";
import { WeightTable } from "#/features/weights/components/WeightTable";
import { useWeights } from "#/features/weights/queries";
import { authClient } from "#/lib/auth-client";
import { m } from "#/paraglide/messages";
import { DashboardSkeleton } from "./DashboardSkeleton";
import { LazyWeightChart } from "./LazyWeightChart";
import { QueryErrorAlert } from "./QueryErrorAlert";
import { RecentPhotosCard } from "./RecentPhotosCard";

const MAX_RECENT_ENTRIES = 5;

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
	const [photoAddOpen, setPhotoAddOpen] = useState(false);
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

	// Only the core weight and goal queries block the dashboard; photos and
	// secondary data render their own states so one failure cannot blank the page.
	if (weights.isError || goal.isError) {
		return <QueryErrorAlert onRetry={refetchAll} retrying={isRetrying} />;
	}

	if (weights.isLoading || goal.isLoading) {
		return <DashboardSkeleton />;
	}

	const entries = weights.data ?? [];
	const photoList = photos.data ?? [];
	const goalData = goal.data ?? null;
	const goalHistory = goals.data ?? [];
	const visibleEntries = entries.slice(0, MAX_RECENT_ENTRIES);
	const secondaryError = goals.isError || settings.isError;
	const secondaryFetching = Boolean(goals.isFetching || settings.isFetching);

	const retrySecondary = () => {
		void Promise.allSettled([goals.refetch(), settings.refetch()]);
	};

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
					{session?.user.name
						? m.greeting({ name: session.user.name.split(" ")[0] })
						: m.your_progress()}
				</h1>
				<Button
					type="button"
					variant="outline"
					size="sm"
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
			)}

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

			<WeekSummaryCard entries={entries} goal={goalData} unit={unit} />

			{entries.length > 0 ? (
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
					<WeightTable entries={visibleEntries} unit={unit} />
				</section>
			) : null}

			<RecentPhotosCard
				photos={photoList}
				isLoading={photos.isLoading}
				isError={photos.isError}
				isFetching={Boolean(photos.isFetching)}
				onRetry={() => void photos.refetch()}
				onOpenDay={openDay}
				onAddPhoto={() => setPhotoAddOpen(true)}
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
			<AddPhotoDialog open={photoAddOpen} onOpenChange={setPhotoAddOpen} />
		</div>
	);
}

import { Link } from "@tanstack/react-router";
import { ImagePlus, Scale, Target } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { Skeleton } from "#/components/ui/skeleton";
import { PhotoDayDialog } from "#/features/chart/components/PhotoDayDialog";
import { WeightChart } from "#/features/chart/components/WeightChart";
import { GoalDialog } from "#/features/goal/components/GoalDialog";
import { useGoal, useGoals, useUpsertGoal } from "#/features/goal/queries";
import { usePhotos } from "#/features/photos/queries";
import type { PhotoWithUrl } from "#/features/photos/server/photos.service";
import { StatsCards } from "#/features/progress/components/StatsCards";
import { WelcomeCard } from "#/features/progress/components/WelcomeCard";
import { useSettings, useWeightUnit } from "#/features/settings/queries";
import { WeekSummaryCard } from "#/features/summary/components/WeekSummaryCard";
import { AddWeightButton } from "#/features/weights/components/AddWeightButton";
import { WeightTable } from "#/features/weights/components/WeightTable";
import { useWeights } from "#/features/weights/queries";
import { authClient } from "#/lib/auth-client";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";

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
	const [visibleCount, setVisibleCount] = useState(5);
	const [photoDay, setPhotoDay] = useState<{
		date: string;
		photos: PhotoWithUrl[];
	} | null>(null);

	if (weights.isError || goal.isError || photos.isError) {
		return (
			<div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-8 text-center">
				<p className="font-medium">{m.query_error()}</p>
				<Button
					type="button"
					variant="outline"
					onClick={() => {
						void weights.refetch();
						void goal.refetch();
						void photos.refetch();
					}}
				>
					{m.retry()}
				</Button>
			</div>
		);
	}

	if (weights.isLoading || goal.isLoading || photos.isLoading) {
		return (
			<div className="space-y-4">
				<div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
					{["a", "b", "c", "d", "e"].map((key, index) => (
						<Skeleton
							key={key}
							className={index === 0 ? "col-span-2 h-32" : "h-24"}
						/>
					))}
				</div>
				<Skeleton className="h-80" />
			</div>
		);
	}

	const entries = weights.data ?? [];
	const photoList = photos.data ?? [];
	const goalData = goal.data ?? null;
	const goalHistory = goals.data ?? [];
	const recentPhotos = photoList.slice(0, 6);
	const visibleEntries = entries.slice(0, visibleCount);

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

			<WeekSummaryCard entries={entries} goal={goalData} unit={unit} />

			{!goalData ? (
				<Card className="border-dashed">
					<CardContent className="flex flex-wrap items-center gap-3 pt-6">
						<Target
							className="size-5 text-muted-foreground"
							aria-hidden="true"
						/>
						<div className="flex-1">
							<p className="font-medium">{m.set_goal()}</p>
							<p className="text-sm text-muted-foreground">
								{m.set_goal_banner_body()}
							</p>
						</div>
						<Button
							type="button"
							onClick={() => {
								setGoalStartNew(false);
								setGoalOpen(true);
							}}
						>
							{m.set_goal()}
						</Button>
					</CardContent>
				</Card>
			) : null}

			<Card>
				<CardContent className="pt-6">
					<WeightChart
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

			<section className="space-y-3">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h2 className="text-lg font-semibold">{m.recent_entries()}</h2>
					{entries.length > 0 ? (
						<div className="flex items-center gap-2">
							<span className="text-sm text-muted-foreground">
								{m.showing_count({
									shown: visibleEntries.length,
									total: entries.length,
								})}
							</span>
							<Link to="/history" className="text-sm font-medium underline">
								{m.history()}
							</Link>
							{visibleCount < entries.length ? (
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => setVisibleCount((count) => count + 5)}
								>
									{m.show_more()}
								</Button>
							) : null}
						</div>
					) : null}
				</div>
				{entries.length === 0 ? (
					<div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-8 text-center">
						<Scale
							className="size-8 text-muted-foreground"
							aria-hidden="true"
						/>
						<p className="font-medium">{m.no_entries_yet()}</p>
						<p className="max-w-sm text-sm text-muted-foreground">
							{m.empty_entries_hint()}
						</p>
						<AddWeightButton />
					</div>
				) : (
					<WeightTable entries={visibleEntries} unit={unit} />
				)}
			</section>

			{recentPhotos.length > 0 ? (
				<Card>
					<CardHeader className="flex flex-row items-center justify-between">
						<CardTitle className="text-base">{m.recent_photos()}</CardTitle>
						<Link to="/photos" className="text-sm font-medium underline">
							{m.view_all()}
						</Link>
					</CardHeader>
					<CardContent>
						<div className="flex gap-2 overflow-x-auto pb-1">
							{recentPhotos.map((photo) => (
								<button
									key={photo.id}
									type="button"
									className="group relative size-24 shrink-0 overflow-hidden rounded-md border bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
									onClick={() => openDay(photo.takenOn)}
								>
									<img
										src={photo.url}
										alt={m.photo_alt({
											date: formatDate(photo.takenOn, "long"),
										})}
										loading="lazy"
										className="size-24 object-cover transition group-hover:scale-105"
									/>
									<span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1.5 pt-4 pb-1 text-[11px] text-white opacity-100 transition md:opacity-0 md:group-hover:opacity-100">
										{formatDate(photo.takenOn, "medium")}
									</span>
								</button>
							))}
						</div>
						{recentPhotos.length < 3 ? (
							<p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
								<ImagePlus className="size-4" aria-hidden="true" />
								{m.few_photos_hint()}
							</p>
						) : null}
					</CardContent>
				</Card>
			) : null}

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

import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { Skeleton } from "#/components/ui/skeleton";
import { PhotoDayDialog } from "#/features/chart/components/PhotoDayDialog";
import { WeightChart } from "#/features/chart/components/WeightChart";
import { GoalDialog } from "#/features/goal/components/GoalDialog";
import { useGoal } from "#/features/goal/queries";
import { usePhotos } from "#/features/photos/queries";
import type { PhotoWithUrl } from "#/features/photos/server/photos.service";
import { StatsCards } from "#/features/progress/components/StatsCards";
import { useWeightUnit } from "#/features/settings/queries";
import { WeightTable } from "#/features/weights/components/WeightTable";
import { useWeights } from "#/features/weights/queries";
import { authClient } from "#/lib/auth-client";
import { m } from "#/paraglide/messages";

/**
 * Authenticated dashboard with stats, chart, recent entries, and recent photos.
 *
 * @returns The dashboard content.
 */
export function Dashboard() {
	const weights = useWeights();
	const goal = useGoal();
	const photos = usePhotos();
	const unit = useWeightUnit();
	const { data: session } = authClient.useSession();
	const [photoDay, setPhotoDay] = useState<{
		date: string;
		photos: PhotoWithUrl[];
	} | null>(null);

	if (weights.isLoading || goal.isLoading || photos.isLoading) {
		return (
			<div className="space-y-4">
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{["a", "b", "c", "d", "e"].map((key) => (
						<Skeleton key={key} className="h-28" />
					))}
				</div>
				<Skeleton className="h-80" />
			</div>
		);
	}

	const entries = weights.data ?? [];
	const photoList = photos.data ?? [];
	const goalData = goal.data ?? null;
	const recentPhotos = photoList.slice(0, 6);

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h1 className="display-title text-3xl font-bold text-foreground">
						{session?.user.name
							? m.greeting({ name: session.user.name.split(" ")[0] })
							: m.your_progress()}
					</h1>
				</div>
				<GoalDialog />
			</div>

			{!goalData ? (
				<div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
					Set a goal to see remaining weight and completion.
				</div>
			) : null}

			<StatsCards entries={entries} goal={goalData} unit={unit} />

			<Card>
				<CardContent className="pt-6">
					<WeightChart
						entries={entries}
						photos={photoList}
						goal={goalData}
						unit={unit}
						onPhotoDayClick={(date, dayPhotos) =>
							setPhotoDay({ date, photos: dayPhotos })
						}
					/>
				</CardContent>
			</Card>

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
								<img
									key={photo.id}
									src={photo.url}
									alt={`Progress on ${photo.takenOn}`}
									loading="lazy"
									className="size-20 shrink-0 rounded-md object-cover"
								/>
							))}
						</div>
					</CardContent>
				</Card>
			) : null}

			<section className="space-y-3">
				<div className="flex items-center justify-between">
					<h2 className="text-lg font-semibold">{m.recent_entries()}</h2>
					{entries.length > 5 ? (
						<span className="text-sm text-muted-foreground">
							Showing 5 of {entries.length}
						</span>
					) : null}
				</div>
				{entries.length === 0 ? (
					<div className="rounded-lg border border-dashed p-8 text-center">
						<p className="font-medium">{m.no_entries_yet()}</p>
						<p className="text-sm text-muted-foreground">
							Use “Add weight” in the header or press W to log your first entry.
						</p>
					</div>
				) : (
					<WeightTable entries={entries.slice(0, 5)} unit={unit} />
				)}
			</section>

			<PhotoDayDialog
				date={photoDay?.date ?? null}
				photos={photoDay?.photos ?? []}
				onOpenChange={(open) => !open && setPhotoDay(null)}
			/>
		</div>
	);
}

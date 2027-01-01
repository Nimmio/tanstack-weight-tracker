import { Link } from "@tanstack/react-router";
import { ImagePlus } from "lucide-react";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { Skeleton } from "#/components/ui/skeleton";
import { photoThumbSrc } from "#/features/photos/photo-src";
import type { PhotoWithUrl } from "#/features/photos/server/photos.service";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";
import { DASHBOARD_RECENT_PHOTOS_LIMIT } from "../hooks/keys";
import { QueryErrorAlert } from "./QueryErrorAlert";

const PHOTO_SKELETON_KEYS = Array.from(
	{ length: DASHBOARD_RECENT_PHOTOS_LIMIT },
	(_, index) => `photo-skeleton-${index}`,
);

type RecentPhotosCardProps = {
	photos: PhotoWithUrl[];
	isLoading: boolean;
	isError: boolean;
	isFetching: boolean;
	onRetry: () => void;
	onOpenDay: (date: string) => void;
	onAddPhoto: (trigger?: HTMLElement | null) => void;
};

/**
 * Recent progress photo strip with its own loading and error states so photo
 * query failures never block the rest of the dashboard.
 *
 * @param props.photos - Recent photos to show, newest first.
 * @param props.isLoading - Whether the photo query is loading.
 * @param props.isError - Whether the photo query failed.
 * @param props.isFetching - Whether a retry is in flight.
 * @param props.onRetry - Refetches the photo query.
 * @param props.onOpenDay - Opens the day dialog for a photo date.
 * @param props.onAddPhoto - Opens the add-photo dialog.
 * @returns The recent photos card, or null when there are no photos.
 */
export function RecentPhotosCard({
	photos,
	isLoading,
	isError,
	isFetching,
	onRetry,
	onOpenDay,
	onAddPhoto,
}: RecentPhotosCardProps) {
	if (isLoading) {
		return (
			<Card>
				<CardHeader className="flex flex-row items-center justify-between">
					<CardTitle className="text-base">{m.recent_photos()}</CardTitle>
					<Skeleton className="h-4 w-16" />
				</CardHeader>
				<CardContent>
					<div className="flex gap-2 overflow-x-auto pb-1">
						{PHOTO_SKELETON_KEYS.map((key) => (
							<Skeleton key={key} className="size-24 shrink-0" />
						))}
					</div>
				</CardContent>
			</Card>
		);
	}

	if (isError) {
		return (
			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.recent_photos()}</CardTitle>
				</CardHeader>
				<CardContent>
					<QueryErrorAlert compact onRetry={onRetry} retrying={isFetching} />
				</CardContent>
			</Card>
		);
	}

	if (photos.length === 0) {
		return null;
	}

	return (
		<Card>
			<CardHeader className="flex flex-row items-center justify-between">
				<CardTitle className="text-base">{m.recent_photos()}</CardTitle>
				<Link to="/photos" className="text-sm font-medium underline">
					{m.view_all()}
				</Link>
			</CardHeader>
			<CardContent>
				<div className="flex gap-2 overflow-x-auto pb-1">
					{photos.map((photo) => (
						<button
							key={photo.id}
							type="button"
							className="group relative size-24 shrink-0 overflow-hidden rounded-md border bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
							onClick={() => onOpenDay(photo.takenOn)}
						>
							<img
								src={photoThumbSrc(photo)}
								alt={m.photo_alt({
									date: formatDate(photo.takenOn, "long"),
								})}
								width={96}
								height={96}
								loading="lazy"
								decoding="async"
								className="size-24 object-cover transition group-hover:scale-105"
							/>
							{/* Visible on touch; revealed by hover or keyboard focus where hover exists. */}
							<span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-1.5 pt-4 pb-1 text-xs text-white transition [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
								{formatDate(photo.takenOn, "medium")}
							</span>
						</button>
					))}
				</div>
				{photos.length < 3 ? (
					<div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
						<ImagePlus className="size-4" aria-hidden="true" />
						<span>{m.few_photos_hint()}</span>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={(event) => onAddPhoto(event.currentTarget)}
						>
							{m.add_more_photos()}
						</Button>
					</div>
				) : null}
			</CardContent>
		</Card>
	);
}

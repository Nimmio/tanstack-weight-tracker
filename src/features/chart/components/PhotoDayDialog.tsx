import { useState } from "react";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Skeleton } from "#/components/ui/skeleton";
import { QueryErrorAlert } from "#/features/dashboard/components/QueryErrorAlert";
import { usePhotosForDay } from "#/features/photos/day-queries";
import { photoThumbSrc } from "#/features/photos/photo-src";
import { useFocusReturn } from "#/hooks/use-focus-return";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";

type PhotoDayDialogProps = {
	date: string | null;
	onOpenChange: (open: boolean) => void;
};

/**
 * Loads and shows one day's photos. Mounted only while the dialog content is,
 * so nothing is requested or signed before a day is opened.
 *
 * @param props.date - Plain date to load.
 * @returns The dialog header and the photo grid or its loading/error state.
 */
function PhotoDayContent({ date }: { date: string }) {
	const { data: photos, isError, isFetching, refetch } = usePhotosForDay(date);
	// Keep showing loaded photos when only a background refresh fails.
	const failed = isError && !photos;

	const description = photos
		? photos.length === 0
			? m.photo_day_empty()
			: photos.length === 1
				? m.photo_on_day_single()
				: m.photos_on_day({ count: photos.length })
		: failed
			? m.photos()
			: m.loading();

	return (
		<>
			<DialogHeader>
				<DialogTitle>{formatDate(date, "long")}</DialogTitle>
				<DialogDescription aria-live="polite">{description}</DialogDescription>
			</DialogHeader>
			{failed ? (
				<QueryErrorAlert
					compact
					onRetry={() => void refetch()}
					retrying={isFetching}
				/>
			) : (
				<div className="grid grid-cols-2 gap-3" aria-busy={!photos}>
					{photos ? (
						photos.map((photo, index) => (
							<a
								key={photo.id}
								href={photo.url}
								target="_blank"
								rel="noopener noreferrer"
								className="block rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
							>
								<img
									src={photoThumbSrc(photo)}
									alt={m.photo_alt({ date: formatDate(photo.takenOn, "long") })}
									width={300}
									height={400}
									loading="lazy"
									decoding="async"
									className="aspect-[3/4] w-full rounded-lg object-cover"
								/>{" "}
								<span className="sr-only">
									{m.photo_open_full_size({
										index: index + 1,
										total: photos.length,
									})}
								</span>
							</a>
						))
					) : (
						<>
							<Skeleton className="aspect-[3/4] w-full rounded-lg" />
							<Skeleton className="aspect-[3/4] w-full rounded-lg" />
						</>
					)}
				</div>
			)}
		</>
	);
}

/**
 * Shows every photo taken on the day selected in the chart or photo strip.
 *
 * @param props.date - The selected plain date, or null when closed.
 * @param props.onOpenChange - Closes the dialog.
 * @returns The photo day dialog.
 */
export function PhotoDayDialog({ date, onOpenChange }: PhotoDayDialogProps) {
	const { onCloseAutoFocus } = useFocusReturn(Boolean(date));
	// Remember the last day so the content stays stable during the close animation.
	const [shownDate, setShownDate] = useState(date);
	if (date !== null && date !== shownDate) {
		setShownDate(date);
	}

	return (
		<Dialog open={Boolean(date)} onOpenChange={onOpenChange}>
			<DialogContent
				className="max-h-[85vh] max-w-2xl overflow-y-auto"
				onCloseAutoFocus={onCloseAutoFocus}
			>
				{shownDate ? <PhotoDayContent date={shownDate} /> : null}
			</DialogContent>
		</Dialog>
	);
}

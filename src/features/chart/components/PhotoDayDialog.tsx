import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import type { PhotoWithUrl } from "#/features/photos/server/photos.service";
import { parseIsoDate } from "#/lib/dates";

type PhotoDayDialogProps = {
	date: string | null;
	photos: PhotoWithUrl[];
	onOpenChange: (open: boolean) => void;
};

/**
 * Shows every photo taken on the day selected in the chart.
 *
 * @param props.date - The selected plain date, or null when closed.
 * @param props.photos - Photos for that day.
 * @param props.onOpenChange - Closes the dialog.
 * @returns The photo day lightbox.
 */
export function PhotoDayDialog({
	date,
	photos,
	onOpenChange,
}: PhotoDayDialogProps) {
	return (
		<Dialog open={Boolean(date)} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-2xl">
				<DialogHeader>
					<DialogTitle>
						{date
							? parseIsoDate(date).toLocaleDateString(undefined, {
									year: "numeric",
									month: "long",
									day: "numeric",
								})
							: "Photos"}
					</DialogTitle>
					<DialogDescription>
						{photos.length} {photos.length === 1 ? "photo" : "photos"} on this
						day
					</DialogDescription>
				</DialogHeader>
				<div className="grid grid-cols-2 gap-3">
					{photos.map((photo) => (
						<img
							key={photo.id}
							src={photo.url}
							alt={`Progress on ${photo.takenOn}`}
							loading="lazy"
							className="aspect-square w-full rounded-lg object-cover"
						/>
					))}
				</div>
			</DialogContent>
		</Dialog>
	);
}

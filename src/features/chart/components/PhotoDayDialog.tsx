import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import type { PhotoWithUrl } from "#/features/photos/server/photos.service";
import { useFocusReturn } from "#/hooks/use-focus-return";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";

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
	const { onCloseAutoFocus } = useFocusReturn(Boolean(date));

	return (
		<Dialog open={Boolean(date)} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-2xl" onCloseAutoFocus={onCloseAutoFocus}>
				<DialogHeader>
					<DialogTitle>
						{date ? formatDate(date, "long") : m.photos()}
					</DialogTitle>
					<DialogDescription>
						{photos.length === 1
							? m.photo_on_day_single()
							: m.photos_on_day({ count: photos.length })}
					</DialogDescription>
				</DialogHeader>
				<div className="grid grid-cols-2 gap-3">
					{photos.map((photo) => (
						<img
							key={photo.id}
							src={photo.url}
							alt={m.photo_alt({ date: formatDate(photo.takenOn, "long") })}
							width={300}
							height={400}
							loading="lazy"
							decoding="async"
							className="aspect-[3/4] w-full rounded-lg object-cover"
						/>
					))}
				</div>
			</DialogContent>
		</Dialog>
	);
}

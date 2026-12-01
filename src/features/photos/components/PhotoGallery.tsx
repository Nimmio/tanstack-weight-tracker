import { CalendarDays, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Skeleton } from "#/components/ui/skeleton";
import { parseIsoDate, todayIso } from "#/lib/dates";
import { m } from "#/paraglide/messages";
import { usePhotos, useRemovePhoto, useUpdatePhotoDate } from "../queries";
import type { PhotoWithUrl } from "../server/photos.service";

/**
 * Formats a photo's plain date for display.
 *
 * @param iso - A `YYYY-MM-DD` string.
 * @returns A localized date.
 */
const SKELETON_KEYS = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"];

function displayDate(iso: string): string {
	return parseIsoDate(iso).toLocaleDateString(undefined, {
		year: "numeric",
		month: "long",
		day: "numeric",
	});
}

/**
 * Grid and lightbox for the user's progress photos.
 *
 * @returns The photo gallery page content.
 */
export function PhotoGallery() {
	const { data: photos = [], isLoading } = usePhotos();
	const [selected, setSelected] = useState<PhotoWithUrl | null>(null);
	const [editingDate, setEditingDate] = useState(false);
	const [dateValue, setDateValue] = useState("");
	const [deleting, setDeleting] = useState(false);
	const updateDate = useUpdatePhotoDate();
	const removePhoto = useRemovePhoto();

	const openPhoto = (photo: PhotoWithUrl) => {
		setSelected(photo);
		setDateValue(photo.takenOn);
		setEditingDate(false);
	};

	if (isLoading) {
		return (
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
				{SKELETON_KEYS.map((key) => (
					<Skeleton key={key} className="aspect-square" />
				))}
			</div>
		);
	}

	if (photos.length === 0) {
		return (
			<div className="rounded-lg border border-dashed p-10 text-center">
				<p className="font-medium">{m.no_photos_yet()}</p>
				<p className="text-sm text-muted-foreground">
					Add a progress photo from the header to start your gallery.
				</p>
			</div>
		);
	}

	return (
		<>
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
				{photos.map((photo) => (
					<button
						key={photo.id}
						type="button"
						className="group relative overflow-hidden rounded-lg border bg-muted text-left"
						onClick={() => openPhoto(photo)}
					>
						<img
							src={photo.url}
							alt={`Progress on ${photo.takenOn}`}
							loading="lazy"
							className="aspect-square w-full object-cover transition group-hover:scale-105"
						/>
						<span className="absolute inset-x-0 bottom-0 bg-black/55 px-2 py-1 text-xs text-white">
							{displayDate(photo.takenOn)}
						</span>
					</button>
				))}
			</div>

			<Dialog
				open={Boolean(selected)}
				onOpenChange={(open) => !open && setSelected(null)}
			>
				<DialogContent className="max-w-2xl">
					{selected ? (
						<>
							<DialogHeader>
								<DialogTitle>{displayDate(selected.takenOn)}</DialogTitle>
								<DialogDescription>Progress photo</DialogDescription>
							</DialogHeader>
							<img
								src={selected.url}
								alt={`Progress on ${selected.takenOn}`}
								className="max-h-[60vh] w-full rounded-lg object-contain"
							/>

							{editingDate ? (
								<div className="flex flex-wrap items-end gap-2">
									<div className="space-y-1">
										<label htmlFor="photo-date" className="text-sm font-medium">
											New date
										</label>
										<Input
											id="photo-date"
											type="date"
											max={todayIso()}
											value={dateValue}
											onChange={(event) => setDateValue(event.target.value)}
										/>
									</div>
									<Button
										type="button"
										size="sm"
										disabled={updateDate.isPending || !dateValue}
										onClick={() => {
											void updateDate
												.mutateAsync({ id: selected.id, takenOn: dateValue })
												.then(() => {
													toast.success("Photo date updated");
													setSelected({ ...selected, takenOn: dateValue });
													setEditingDate(false);
												})
												.catch((error: unknown) => {
													toast.error(
														error instanceof Error
															? error.message
															: "Unable to update date",
													);
												});
										}}
									>
										Save date
									</Button>
									<Button
										type="button"
										variant="ghost"
										size="sm"
										onClick={() => setEditingDate(false)}
									>
										Cancel
									</Button>
								</div>
							) : (
								<div className="flex justify-between gap-2">
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => setEditingDate(true)}
									>
										<CalendarDays className="size-4" aria-hidden="true" />
										Change date
									</Button>
									<Button
										type="button"
										variant="destructive"
										size="sm"
										onClick={() => setDeleting(true)}
									>
										<Trash2 className="size-4" aria-hidden="true" />
										Delete photo
									</Button>
								</div>
							)}
						</>
					) : null}
				</DialogContent>
			</Dialog>

			<AlertDialog open={deleting} onOpenChange={setDeleting}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete this photo?</AlertDialogTitle>
						<AlertDialogDescription>
							This removes the photo from the gallery and object storage.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={removePhoto.isPending}
							onClick={() => {
								if (!selected) {
									return;
								}
								void removePhoto
									.mutateAsync(selected.id)
									.then(() => {
										toast.success("Photo deleted");
										setSelected(null);
										setDeleting(false);
									})
									.catch((error: unknown) => {
										toast.error(
											error instanceof Error
												? error.message
												: "Unable to delete photo",
										);
									});
							}}
						>
							Delete
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}

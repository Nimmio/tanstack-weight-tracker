import {
	CalendarDays,
	ChevronLeft,
	ChevronRight,
	Images,
	Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { todayIso } from "#/lib/dates";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";
import { usePhotos, useRemovePhoto, useUpdatePhotoDate } from "../queries";
import type { PhotoWithUrl } from "../server/photos.service";
import { AddPhotoButton } from "./AddPhotoButton";

const SKELETON_KEYS = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"];

/**
 * Grid and lightbox for the user's progress photos.
 *
 * @returns The photo gallery page content.
 */
export function PhotoGallery() {
	const { data: photos = [], isLoading } = usePhotos();
	const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
	const [editingDate, setEditingDate] = useState(false);
	const [dateValue, setDateValue] = useState("");
	const [deleting, setDeleting] = useState(false);
	const pointerStart = useRef<number | null>(null);
	const updateDate = useUpdatePhotoDate();
	const removePhoto = useRemovePhoto();

	const groups = useMemo(() => {
		const map = new Map<string, PhotoWithUrl[]>();
		for (const photo of photos) {
			const key = photo.takenOn.slice(0, 7);
			const bucket = map.get(key) ?? [];
			bucket.push(photo);
			map.set(key, bucket);
		}
		return [...map.entries()];
	}, [photos]);

	const selected = selectedIndex === null ? null : photos[selectedIndex];

	const openPhoto = (photo: PhotoWithUrl) => {
		setSelectedIndex(photos.findIndex((item) => item.id === photo.id));
		setDateValue(photo.takenOn);
		setEditingDate(false);
	};

	const step = useCallback(
		(direction: -1 | 1) => {
			setSelectedIndex((index) => {
				if (index === null) {
					return index;
				}
				const next = index + direction;
				if (next < 0 || next >= photos.length) {
					return index;
				}
				setDateValue(photos[next].takenOn);
				return next;
			});
		},
		[photos],
	);

	useEffect(() => {
		if (selectedIndex === null) {
			return;
		}
		const onKeyDown = (event: KeyboardEvent) => {
			// Let form controls and editable fields handle their own arrow keys.
			const target = event.target;
			const editingField =
				target instanceof HTMLElement &&
				Boolean(target.closest("input, textarea, select, [contenteditable]"));
			if (editingDate || editingField) {
				return;
			}
			if (event.key === "ArrowLeft") {
				event.preventDefault();
				step(-1);
			}
			if (event.key === "ArrowRight") {
				event.preventDefault();
				step(1);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [selectedIndex, step, editingDate]);

	if (isLoading) {
		return (
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
				{SKELETON_KEYS.map((key) => (
					<Skeleton key={key} className="aspect-[3/4] w-full" />
				))}
			</div>
		);
	}

	if (photos.length === 0) {
		return (
			<div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
				<Images className="size-8 text-muted-foreground" aria-hidden="true" />
				<p className="font-medium">{m.no_photos_yet()}</p>
				<p className="max-w-sm text-sm text-muted-foreground">
					{m.add_photo_empty_hint()}
				</p>
				<AddPhotoButton />
			</div>
		);
	}

	return (
		<>
			<div className="space-y-8">
				{groups.map(([month, monthPhotos]) => (
					<section key={month} className="space-y-3">
						<h2 className="text-sm font-semibold text-muted-foreground">
							{formatDate(`${month}-01`, "monthYear")} ·{" "}
							{m.photo_count({ count: monthPhotos.length })}
						</h2>
						<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
							{monthPhotos.map((photo) => (
								<button
									key={photo.id}
									type="button"
									className="group relative overflow-hidden rounded-lg border bg-muted text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
									onClick={() => openPhoto(photo)}
								>
									<img
										src={photo.url}
										alt={m.photo_alt({
											date: formatDate(photo.takenOn, "long"),
										})}
										loading="lazy"
										className="aspect-[3/4] w-full object-cover transition group-hover:scale-105"
									/>
									<span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 pt-6 pb-1 text-xs text-white transition md:opacity-0 md:group-hover:opacity-100 md:group-focus-visible:opacity-100">
										{formatDate(photo.takenOn, "long")}
									</span>
								</button>
							))}
						</div>
					</section>
				))}
			</div>

			<Dialog
				open={Boolean(selected)}
				onOpenChange={(open) => !open && setSelectedIndex(null)}
			>
				<DialogContent className="max-w-3xl">
					{selected ? (
						<>
							<DialogHeader>
								<DialogTitle>
									{formatDate(selected.takenOn, "long")}
									<span className="ml-2 text-sm font-normal text-muted-foreground">
										{selectedIndex === null ? "" : selectedIndex + 1} /{" "}
										{photos.length}
									</span>
								</DialogTitle>
								<DialogDescription className="sr-only">
									{m.photo_preview_alt()}
								</DialogDescription>
							</DialogHeader>

							<div
								className="relative"
								onPointerDown={(event) => {
									pointerStart.current = event.clientX;
								}}
								onPointerUp={(event) => {
									if (pointerStart.current === null) {
										return;
									}
									const delta = event.clientX - pointerStart.current;
									pointerStart.current = null;
									if (delta > 50) {
										step(-1);
									}
									if (delta < -50) {
										step(1);
									}
								}}
							>
								<img
									src={selected.url}
									alt={m.photo_alt({
										date: formatDate(selected.takenOn, "long"),
									})}
									className="max-h-[70vh] w-full touch-pan-y rounded-lg object-contain"
								/>
								<Button
									type="button"
									variant="secondary"
									size="icon"
									className="absolute top-1/2 left-2 -translate-y-1/2"
									aria-label={m.previous()}
									disabled={selectedIndex === 0}
									onClick={() => step(-1)}
								>
									<ChevronLeft className="size-4" aria-hidden="true" />
								</Button>
								<Button
									type="button"
									variant="secondary"
									size="icon"
									className="absolute top-1/2 right-2 -translate-y-1/2"
									aria-label={m.next()}
									disabled={
										selectedIndex === null || selectedIndex >= photos.length - 1
									}
									onClick={() => step(1)}
								>
									<ChevronRight className="size-4" aria-hidden="true" />
								</Button>
							</div>

							{editingDate ? (
								<div className="flex flex-wrap items-end gap-2">
									<div className="space-y-1">
										<label htmlFor="photo-date" className="text-sm font-medium">
											{m.new_date()}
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
													toast.success(m.update_date_success());
													setEditingDate(false);
												})
												.catch((error: unknown) => {
													toast.error(
														error instanceof Error
															? error.message
															: m.update_date_error(),
													);
												});
										}}
									>
										{m.save_date()}
									</Button>
									<Button
										type="button"
										variant="ghost"
										size="sm"
										onClick={() => setEditingDate(false)}
									>
										{m.cancel()}
									</Button>
								</div>
							) : (
								<TooltipProvider>
									<div className="flex items-center justify-between gap-2">
										<Tooltip>
											<TooltipTrigger asChild>
												<Button
													type="button"
													variant="outline"
													size="icon"
													aria-label={m.change_date()}
													onClick={() => {
														setDateValue(selected.takenOn);
														setEditingDate(true);
													}}
												>
													<CalendarDays className="size-4" aria-hidden="true" />
												</Button>
											</TooltipTrigger>
											<TooltipContent>{m.change_date()}</TooltipContent>
										</Tooltip>
										<Tooltip>
											<TooltipTrigger asChild>
												<Button
													type="button"
													variant="destructive"
													size="icon"
													aria-label={m.delete_photo()}
													onClick={() => setDeleting(true)}
												>
													<Trash2 className="size-4" aria-hidden="true" />
												</Button>
											</TooltipTrigger>
											<TooltipContent>{m.delete_photo()}</TooltipContent>
										</Tooltip>
									</div>
								</TooltipProvider>
							)}
						</>
					) : null}
				</DialogContent>
			</Dialog>

			<AlertDialog open={deleting} onOpenChange={setDeleting}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{m.delete_photo_title()}</AlertDialogTitle>
						<AlertDialogDescription>
							{m.delete_photo_description()}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
						<AlertDialogAction
							disabled={removePhoto.isPending}
							onClick={() => {
								if (!selected) {
									return;
								}
								void removePhoto
									.mutateAsync(selected.id)
									.then(() => {
										toast.success(m.photo_deleted());
										setSelectedIndex(null);
										setDeleting(false);
									})
									.catch((error: unknown) => {
										toast.error(
											error instanceof Error
												? error.message
												: m.delete_photo_error(),
										);
									});
							}}
						>
							{m.delete()}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}

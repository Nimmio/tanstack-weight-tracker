import { CalendarDays, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { DatePickerField } from "#/components/DatePickerField";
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
import { Label } from "#/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { useFocusReturn } from "#/hooks/use-focus-return";
import { todayIso } from "#/lib/dates";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";
import { useRemovePhoto, useUpdatePhotoDate } from "../queries";
import type { PhotoAngle } from "../schemas";
import type { PhotoWithUrl } from "../server/photos.service";

type AngleValue = "NONE" | PhotoAngle;

type PhotoLightboxProps = {
	photos: PhotoWithUrl[];
	index: number | null;
	onIndexChange: (index: number | null) => void;
	/** Focus target when the photo that opened the lightbox no longer exists. */
	focusFallback?: () => HTMLElement | null;
};

/**
 * Full-screen photo lightbox with prev/next navigation, date/angle/note
 * editing, and confirmed deletion. Keyboard navigation is handled on the
 * dialog content so it stays scoped to the open modal.
 *
 * @param props.photos - The currently filtered photos.
 * @param props.index - The selected index, or null when closed.
 * @param props.onIndexChange - Called when navigating or closing.
 * @param props.focusFallback - Focus target when the trigger was deleted.
 * @returns The lightbox dialog and its delete confirmation.
 */
export function PhotoLightbox({
	photos,
	index,
	onIndexChange,
	focusFallback,
}: PhotoLightboxProps) {
	const [editingDate, setEditingDate] = useState(false);
	const [dateValue, setDateValue] = useState("");
	const [angleValue, setAngleValue] = useState<AngleValue>("NONE");
	const [noteValue, setNoteValue] = useState("");
	const [deleting, setDeleting] = useState(false);
	const pointerStart = useRef<number | null>(null);
	const deletedRef = useRef(false);
	const updateDate = useUpdatePhotoDate();
	const removePhoto = useRemovePhoto();

	const selected = index === null ? null : (photos[index] ?? null);
	const { onCloseAutoFocus } = useFocusReturn(Boolean(selected), focusFallback);
	const deleteFocus = useFocusReturn(deleting);

	// Keep the edit fields in sync when stepping to another photo or after a
	// mutation refreshes the list.
	useEffect(() => {
		if (index === null) {
			setEditingDate(false);
			return;
		}
		const photo = photos[index];
		if (!photo) return;
		setDateValue(photo.takenOn);
		setAngleValue(photo.angle ?? "NONE");
		setNoteValue(photo.note ?? "");
	}, [index, photos]);

	const step = useCallback(
		(direction: -1 | 1) => {
			if (index === null) return;
			const next = index + direction;
			if (next < 0 || next >= photos.length) return;
			onIndexChange(next);
		},
		[index, photos.length, onIndexChange],
	);

	const isFirst = index === 0;
	const isLast = index === null || index >= photos.length - 1;

	const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
		if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
		// Let date editing controls and the calendar popover handle their own keys.
		if (editingDate) return;
		const target = event.target;
		const editingField =
			target instanceof HTMLElement &&
			Boolean(
				target.closest(
					'input, textarea, select, [contenteditable], [data-slot="popover-content"]',
				),
			);
		if (editingField) return;
		event.preventDefault();
		step(event.key === "ArrowLeft" ? -1 : 1);
	};

	return (
		<>
			<Dialog
				open={Boolean(selected)}
				onOpenChange={(open) => !open && onIndexChange(null)}
			>
				<DialogContent
					className="max-w-3xl"
					onCloseAutoFocus={onCloseAutoFocus}
					onKeyDown={handleKeyDown}
				>
					{selected ? (
						<>
							<p aria-live="polite" className="sr-only">
								{index !== null
									? m.photo_position({
											index: index + 1,
											total: photos.length,
										})
									: ""}
							</p>
							<DialogHeader>
								<DialogTitle>
									{formatDate(selected.takenOn, "long")}
									<span className="ml-2 text-sm font-normal text-muted-foreground">
										{index === null ? "" : index + 1} / {photos.length}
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
									width={900}
									height={1200}
									decoding="async"
									className="max-h-[70vh] w-full touch-pan-y rounded-lg object-contain"
								/>
								{/* Stay focusable while at the edge so keyboard focus is not lost. */}
								<Button
									type="button"
									variant="secondary"
									size="icon"
									className="absolute top-1/2 left-2 -translate-y-1/2 aria-disabled:opacity-50"
									aria-label={m.previous()}
									aria-disabled={isFirst}
									onClick={() => {
										if (!isFirst) step(-1);
									}}
								>
									<ChevronLeft className="size-4" aria-hidden="true" />
								</Button>
								<Button
									type="button"
									variant="secondary"
									size="icon"
									className="absolute top-1/2 right-2 -translate-y-1/2 aria-disabled:opacity-50"
									aria-label={m.next()}
									aria-disabled={isLast}
									onClick={() => {
										if (!isLast) step(1);
									}}
								>
									<ChevronRight className="size-4" aria-hidden="true" />
								</Button>
							</div>

							{editingDate ? (
								<div className="space-y-3">
									<div className="flex flex-wrap items-end gap-2">
										<DatePickerField
											id="photo-date"
											label={m.new_date()}
											value={dateValue}
											onChange={setDateValue}
											maxDate={todayIso()}
										/>
										<Button
											type="button"
											size="sm"
											disabled={updateDate.isPending || !dateValue}
											onClick={() => {
												void updateDate
													.mutateAsync({
														id: selected.id,
														takenOn: dateValue,
														angle: angleValue === "NONE" ? null : angleValue,
														note: noteValue.trim() ? noteValue.trim() : null,
													})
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
									<div className="space-y-2">
										<p className="text-sm font-medium">
											{m.photo_angle_label()}
										</p>
										<ToggleGroup
											type="single"
											size="sm"
											value={angleValue}
											onValueChange={(next) => {
												if (
													next === "NONE" ||
													next === "FRONT" ||
													next === "SIDE" ||
													next === "BACK"
												) {
													setAngleValue(next);
												}
											}}
											aria-label={m.photo_angle_label()}
											className="flex flex-wrap gap-1"
										>
											<ToggleGroupItem value="NONE" className="min-h-10">
												{m.photo_angle_untagged()}
											</ToggleGroupItem>
											<ToggleGroupItem value="FRONT" className="min-h-10">
												{m.photo_angle_front()}
											</ToggleGroupItem>
											<ToggleGroupItem value="SIDE" className="min-h-10">
												{m.photo_angle_side()}
											</ToggleGroupItem>
											<ToggleGroupItem value="BACK" className="min-h-10">
												{m.photo_angle_back()}
											</ToggleGroupItem>
										</ToggleGroup>
									</div>
									<div className="space-y-2">
										<Label htmlFor="photo-edit-note">{m.note_optional()}</Label>
										<Input
											id="photo-edit-note"
											value={noteValue}
											onChange={(event) => setNoteValue(event.target.value)}
											maxLength={200}
										/>
									</div>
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
														setAngleValue(selected.angle ?? "NONE");
														setNoteValue(selected.note ?? "");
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
													onClick={(event) => {
														deleteFocus.remember(event.currentTarget);
														deletedRef.current = false;
														setDeleting(true);
													}}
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
				<AlertDialogContent
					onCloseAutoFocus={(event) => {
						if (deletedRef.current) {
							// The photo is gone; the lightbox restores focus to the gallery instead.
							event.preventDefault();
							return;
						}
						deleteFocus.onCloseAutoFocus(event);
					}}
				>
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
										deletedRef.current = true;
										onIndexChange(null);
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

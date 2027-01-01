import { cn } from "cn";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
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
import { QueryErrorAlert } from "#/features/dashboard/components/QueryErrorAlert";
import { useFocusReturn } from "#/hooks/use-focus-return";
import { formatDate } from "#/lib/format";
import { toSafeErrorMessage } from "#/lib/safe-errors";
import { m } from "#/paraglide/messages";
import { usePhotoEditForm } from "../hooks/use-photo-edit-form";
import { usePhotoUrlRecovery } from "../hooks/use-photo-url-recovery";
import { usePhoto, useRemovePhoto, useUpdatePhotoDate } from "../queries";
import type { PhotoWithUrl } from "../server/photos.service";
import { PhotoEditForm } from "./PhotoEditForm";
import { PhotoLightboxToolbar } from "./PhotoLightboxToolbar";
import { angleLabel } from "./photo-labels";

/** Start loading the next page when this few loaded photos are left. */
const PREFETCH_DISTANCE = 3;

type PhotoLightboxProps = {
	/** The photos loaded so far. */
	photos: PhotoWithUrl[];
	/** Stable selection by photo ID so refetches do not jump to another photo. */
	selectedId: string | null;
	onSelectedIdChange: (id: string | null) => void;
	/** The selected photo when it is outside the loaded pages. */
	detachedPhoto?: PhotoWithUrl | null;
	/** True while the server has photos beyond the loaded ones. */
	hasMore?: boolean;
	isLoadingMore?: boolean;
	/** True after the next page failed; pauses automatic loading. */
	loadMoreFailed?: boolean;
	onLoadMore?: () => void;
	/** Focus target when the photo that opened the lightbox no longer exists. */
	focusFallback?: () => HTMLElement | null;
};

/**
 * Full-screen photo lightbox with prev/next navigation, date/angle/note
 * editing, and confirmed deletion. Keyboard navigation is handled on the
 * dialog content so it stays scoped to the open modal.
 *
 * Navigation covers the loaded photos and fetches the next page near their end.
 *
 * @param props.photos - The loaded photos of the active filter.
 * @param props.selectedId - The selected photo ID, or null when closed.
 * @param props.onSelectedIdChange - Called when navigating or closing.
 * @param props.detachedPhoto - The selected photo when it is not in `photos`.
 * @param props.hasMore - Whether further photos can be loaded.
 * @param props.isLoadingMore - Whether the next page is loading.
 * @param props.loadMoreFailed - Whether the last next-page request failed.
 * @param props.onLoadMore - Requests the next page.
 * @param props.focusFallback - Focus target when the trigger was deleted.
 * @returns The lightbox dialog and its delete confirmation.
 */
export function PhotoLightbox({
	photos,
	selectedId,
	onSelectedIdChange,
	detachedPhoto = null,
	hasMore = false,
	isLoadingMore = false,
	loadMoreFailed = false,
	onLoadMore,
	focusFallback,
}: PhotoLightboxProps) {
	const [deleting, setDeleting] = useState(false);
	/** The last loaded photo while the user waits for the one after it. */
	const [advanceFromId, setAdvanceFromId] = useState<string | null>(null);
	/** List URL that failed to load and is replaced by a freshly signed one. */
	const [failedUrl, setFailedUrl] = useState<string | null>(null);
	const pointerStart = useRef<number | null>(null);
	const deletedRef = useRef(false);
	const updateDate = useUpdatePhotoDate();
	const removePhoto = useRemovePhoto();

	const foundIndex =
		selectedId === null
			? -1
			: photos.findIndex((photo) => photo.id === selectedId);
	const index = foundIndex === -1 ? null : foundIndex;
	const selected =
		index === null
			? detachedPhoto?.id === selectedId
				? detachedPhoto
				: null
			: (photos[index] ?? null);
	// An expired URL is renewed for this photo only, not for every loaded page.
	const renewed = usePhoto(
		selected && selected.url === failedUrl ? selected.id : null,
	);
	const recoverRenewedUrl = usePhotoUrlRecovery(renewed.refetch);
	const form = usePhotoEditForm(selected);
	const { onCloseAutoFocus } = useFocusReturn(Boolean(selected), focusFallback);
	const deleteFocus = useFocusReturn(deleting);

	const select = useCallback(
		(id: string | null) => {
			setAdvanceFromId(null);
			onSelectedIdChange(id);
		},
		[onSelectedIdChange],
	);

	const isFirst = index === null || index === 0;
	const isAtLoadedEnd = index !== null && index >= photos.length - 1;
	const isLast = index === null || (isAtLoadedEnd && !hasMore);
	const isWaiting = isAtLoadedEnd && advanceFromId === selectedId;

	const step = (direction: -1 | 1) => {
		if (index === null) return;
		const nextPhoto = photos[index + direction];
		if (nextPhoto) {
			select(nextPhoto.id);
		} else if (direction === 1 && hasMore) {
			setAdvanceFromId(selectedId);
			onLoadMore?.();
		}
	};

	// Load ahead so navigation rarely has to wait. A failed page is only
	// retried by the user.
	const isNearLoadedEnd =
		index !== null && index >= photos.length - PREFETCH_DISTANCE;
	useEffect(() => {
		if (isNearLoadedEnd && hasMore && !isLoadingMore && !loadMoreFailed) {
			onLoadMore?.();
		}
	}, [isNearLoadedEnd, hasMore, isLoadingMore, loadMoreFailed, onLoadMore]);

	// Finish a "next" that had to wait for its page, unless the user has started
	// editing or deleting the current photo in the meantime.
	const awaitedId =
		index !== null && advanceFromId === selectedId
			? (photos[index + 1]?.id ?? null)
			: null;
	useEffect(() => {
		if (awaitedId !== null) select(awaitedId);
	}, [awaitedId, select]);

	// "24+" while the server has more photos than the loaded ones.
	const loadedTotal = hasMore ? `${photos.length}+` : String(photos.length);

	const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
		if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
		// Let date editing controls and the calendar popover handle their own keys.
		if (form.editing) return;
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

	const handleSave = () => {
		if (!selected) return;
		void updateDate
			.mutateAsync({
				id: selected.id,
				takenOn: form.dateValue,
				angle: form.angleValue === "NONE" ? null : form.angleValue,
				note: form.noteValue.trim() ? form.noteValue.trim() : null,
			})
			.then(() => {
				toast.success(m.update_date_success());
				form.stopEditing();
			})
			.catch((error: unknown) => {
				toast.error(toSafeErrorMessage(error, m.update_date_error()));
			});
	};

	return (
		<>
			<Dialog
				open={Boolean(selected)}
				onOpenChange={(open) => !open && select(null)}
			>
				<DialogContent
					className="max-h-[calc(100dvh-2rem)] max-w-3xl overflow-y-auto"
					onCloseAutoFocus={onCloseAutoFocus}
					onKeyDown={handleKeyDown}
				>
					{selected ? (
						<>
							<p aria-live="polite" className="sr-only">
								{index !== null
									? m.photo_position({
											index: index + 1,
											total: loadedTotal,
										})
									: ""}
								{isWaiting && isLoadingMore ? ` ${m.loading()}` : ""}
							</p>
							<DialogHeader>
								<DialogTitle>
									{formatDate(selected.takenOn, "long")}
									<span className="ml-2 text-sm font-normal text-muted-foreground">
										{index === null ? "" : `${index + 1} / ${loadedTotal}`}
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
									src={renewed.data?.url ?? selected.url}
									onError={() => {
										if (selected.url === failedUrl) {
											recoverRenewedUrl(selected.id);
										} else {
											setFailedUrl(selected.url);
										}
									}}
									alt={m.photo_alt_angle({
										date: formatDate(selected.takenOn, "long"),
										angle: angleLabel(selected.angle),
									})}
									width={900}
									height={1200}
									decoding="async"
									className={cn(
										"w-full touch-pan-y rounded-lg object-contain",
										form.editing ? "max-h-[40vh]" : "max-h-[70vh]",
									)}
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
									aria-busy={isWaiting && isLoadingMore}
									onClick={() => {
										if (!isLast) step(1);
									}}
								>
									<ChevronRight className="size-4" aria-hidden="true" />
								</Button>
							</div>

							{isAtLoadedEnd && hasMore && loadMoreFailed ? (
								<QueryErrorAlert
									compact
									onRetry={() => step(1)}
									retrying={isLoadingMore}
								/>
							) : null}

							{!form.editing && selected.note ? (
								<p className="rounded-md bg-muted/50 px-3 py-2 text-sm whitespace-pre-wrap text-muted-foreground">
									<span className="sr-only">{m.note()}: </span>
									<span>{selected.note}</span>
								</p>
							) : null}

							{form.editing ? (
								<PhotoEditForm
									dateValue={form.dateValue}
									angleValue={form.angleValue}
									noteValue={form.noteValue}
									saving={updateDate.isPending}
									onDateChange={form.setDateValue}
									onAngleChange={form.setAngleValue}
									onNoteChange={form.setNoteValue}
									onSave={handleSave}
									onCancel={form.stopEditing}
								/>
							) : (
								<PhotoLightboxToolbar
									onChangeDate={() => {
										setAdvanceFromId(null);
										form.startEditing();
									}}
									onDelete={(trigger) => {
										deleteFocus.remember(trigger);
										deletedRef.current = false;
										setAdvanceFromId(null);
										setDeleting(true);
									}}
								/>
							)}
						</>
					) : null}
				</DialogContent>
			</Dialog>

			<AlertDialog open={deleting} onOpenChange={setDeleting}>
				<AlertDialogContent
					onCloseAutoFocus={(event) => {
						if (deletedRef.current) {
							// The photo and the lightbox are gone; continue in the gallery.
							event.preventDefault();
							focusFallback?.()?.focus();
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
										select(null);
										setDeleting(false);
									})
									.catch((error: unknown) => {
										toast.error(
											toSafeErrorMessage(error, m.delete_photo_error()),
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

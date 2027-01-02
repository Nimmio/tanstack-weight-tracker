import { useQueryClient } from "@tanstack/react-query";
import { XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { DatePickerField } from "#/components/DatePickerField";
import { PhotoPicker } from "#/components/PhotoPicker";
import { SignInLink } from "#/components/SignInLink";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Progress } from "#/components/ui/progress";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { authClient } from "#/lib/auth-client";
import { todayIso } from "#/lib/dates";
import { readPhotoDate } from "#/lib/exif-date";
import { toSafeErrorMessage } from "#/lib/safe-errors";
import { uploadCancelled } from "#/lib/upload";
import { m } from "#/paraglide/messages";
import { photosKeys } from "../queries";
import type { PhotoAngle } from "../schemas";
import { updatePhotoDate } from "../server/photos";
import { preparePhoto, storePhoto } from "../upload-photo";

type AngleChoice = PhotoAngle | "NONE";

type AddPhotoDialogProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
};

/** The date of one chosen photo, and whether it was read from the file. */
type PhotoDate = { date: string; fromPhoto: boolean };

/** What the first attempt sent, so a retry never adds the photo twice. */
type Attempt = { prepared: File; createdAt: string };

/**
 * Two-step photo dialog: choose and preview files, then upload them. Each photo
 * gets the capture date from its file, otherwise the date field's, which is
 * today; a date set before choosing wins. The upload can be cancelled until
 * the server is saving.
 *
 * @param props.open - Whether the dialog is visible.
 * @param props.onOpenChange - Called when the dialog opens or closes.
 * @returns The add-photo dialog.
 */
export function AddPhotoDialog({ open, onOpenChange }: AddPhotoDialogProps) {
	const [takenOn, setTakenOn] = useState(todayIso());
	const [dateChosen, setDateChosen] = useState(false);
	const [angle, setAngle] = useState<AngleChoice>("NONE");
	const [note, setNote] = useState("");
	const [files, setFiles] = useState<File[]>([]);
	const [dates, setDates] = useState(() => new Map<File, PhotoDate>());
	const [reading, setReading] = useState(0);
	const [progress, setProgress] = useState(0);
	const [status, setStatus] = useState<
		"idle" | "preparing" | "uploading" | "saving"
	>("idle");
	const [failure, setFailure] = useState<{ cause: unknown } | null>(null);
	const [cancelled, setCancelled] = useState(false);
	const attempts = useRef(new WeakMap<File, Attempt>());
	const abort = useRef<AbortController | null>(null);
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();

	const busy = status !== "idle";
	const saving = status === "saving";

	useEffect(() => {
		// Upload messages are inline only; never keep a stale one for the next open.
		if (!open) {
			setFailure(null);
			setCancelled(false);
		}
	}, [open]);

	useEffect(() => () => abort.current?.abort(), []);

	const dateOf = (file: File): PhotoDate =>
		dates.get(file) ?? { date: takenOn, fromPhoto: false };

	const changeDate = (file: File, date: string) => {
		setDates((current) =>
			new Map(current).set(file, { date, fromPhoto: false }),
		);
	};

	const changeFiles = async (next: File[]) => {
		setCancelled(false);
		const added = next.filter((file) => !files.includes(file));
		if (added.length === 0) {
			setFiles(next);
			return;
		}
		setReading((count) => count + 1);
		// Read before shrinking, which drops the capture date.
		const read = await Promise.all(
			added.map(async (file) => {
				const date = dateChosen ? null : await readPhotoDate(file);
				return [
					file,
					{ date: date ?? takenOn, fromPhoto: date !== null },
				] as const;
			}),
		);
		setDates((current) => new Map([...current, ...read]));
		setFiles((current) => [...current, ...added]);
		setReading((count) => count - 1);
	};

	const handleOpenChange = (nextOpen: boolean) => {
		if (!nextOpen) {
			// The server is already working, so closing would hide the outcome.
			if (saving) return;
			abort.current?.abort();
			setFailure(null);
			setCancelled(false);
		}
		onOpenChange(nextOpen);
	};

	const cancelUpload = () => {
		abort.current?.abort();
		setCancelled(true);
	};

	const upload = async () => {
		if (files.length === 0) {
			return;
		}
		setFailure(null);
		setCancelled(false);
		const controller = new AbortController();
		const { signal } = controller;
		abort.current = controller;
		const batch = [...files];
		const uploaded = new Set<File>();

		try {
			for (const [index, file] of batch.entries()) {
				if (signal.aborted) throw uploadCancelled();
				setStatus("preparing");
				setProgress(0);
				let attempt = attempts.current.get(file);
				const isRetry = attempt !== undefined;
				if (!attempt) {
					attempt = {
						prepared: await preparePhoto(file),
						createdAt: new Date().toISOString(),
					};
					attempts.current.set(file, attempt);
				}
				const details = {
					takenOn: dateOf(file).date,
					angle: angle === "NONE" ? null : angle,
					note: note.trim() ? note.trim() : null,
				};
				const saved = await storePhoto(
					attempt.prepared,
					{ ...details, createdAt: attempt.createdAt, weightEntryId: null },
					{
						signal,
						onPhase: setStatus,
						onProgress: (value) => {
							setProgress(
								Math.round(((index + value / 100) / batch.length) * 100),
							);
						},
					},
				);
				// Only the answer to the first attempt may have been lost. Then the
				// server returns that photo, without what was changed since.
				if (
					isRetry &&
					(saved.takenOn !== details.takenOn ||
						saved.angle !== details.angle ||
						saved.note !== details.note)
				) {
					await updatePhotoDate({ data: { id: saved.id, ...details } });
				}
				uploaded.add(file);
			}

			toast.success(
				batch.length > 1 ? m.photos_uploaded() : m.photo_uploaded(),
			);
			setCancelled(false);
			setFiles([]);
			setDates(new Map());
			setAngle("NONE");
			setNote("");
			setTakenOn(todayIso());
			setDateChosen(false);
			onOpenChange(false);
		} catch (uploadError) {
			// Keep only the files that still need uploading so a retry never
			// uploads already-saved photos a second time.
			if (uploaded.size > 0) {
				setFiles((current) => current.filter((file) => !uploaded.has(file)));
			}
			// Cancelling is what the user asked for, not a failure.
			if (!signal.aborted) setFailure({ cause: uploadError });
		} finally {
			setStatus("idle");
			const userId = session?.user.id;
			if (userId) {
				// Not awaited: a slow refresh must not keep the dialog locked, and
				// its failure does not undo the upload.
				void Promise.resolve(
					queryClient.invalidateQueries({
						queryKey: photosKeys.list(userId),
					}),
				).catch(() => {});
			}
		}
	};

	const dateField = (file: File | undefined, index?: number) => {
		const id = index === undefined ? "photo-date" : `photo-date-${index}`;
		const { date, fromPhoto } = file
			? dateOf(file)
			: { date: takenOn, fromPhoto: false };
		return (
			<div className="space-y-1">
				<DatePickerField
					id={id}
					label={
						index === undefined
							? m.photo_date()
							: m.photo_date_n({ index: index + 1 })
					}
					value={date}
					onChange={(next) => {
						if (file) {
							changeDate(file, next);
						} else {
							setTakenOn(next);
							setDateChosen(true);
						}
					}}
					dateStyle={index === undefined ? "long" : "medium"}
					describedBy={fromPhoto ? `${id}-hint` : undefined}
				/>
				{fromPhoto ? (
					<p id={`${id}-hint`} className="text-xs text-muted-foreground">
						{m.photo_date_from_photo()}
					</p>
				) : null}
			</div>
		);
	};

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent
				showCloseButton={false}
				className="flex max-h-[calc(100dvh-1rem)] flex-col"
				onInteractOutside={(event) => {
					// A stray tap must not throw away a running upload.
					if (busy) event.preventDefault();
				}}
			>
				<DialogHeader>
					<DialogTitle>{m.add_photo()}</DialogTitle>
					<DialogDescription>{m.add_photo_description()}</DialogDescription>
				</DialogHeader>

				<div className="min-h-0 space-y-4 overflow-y-auto px-1">
					<fieldset
						disabled={busy}
						className="m-0 min-w-0 space-y-4 border-0 p-0"
					>
						{files.length > 1 ? null : dateField(files[0])}
						<div className="space-y-2">
							<p className="text-sm font-medium">{m.photo_angle_label()}</p>
							<ToggleGroup
								type="single"
								size="sm"
								value={angle}
								disabled={busy}
								onValueChange={(next) => {
									if (
										next === "NONE" ||
										next === "FRONT" ||
										next === "SIDE" ||
										next === "BACK"
									) {
										setAngle(next);
									}
								}}
								aria-label={m.photo_angle_label()}
								className="flex flex-wrap gap-1"
							>
								<ToggleGroupItem
									value="NONE"
									aria-label={m.photo_angle_untagged()}
									className="min-h-10"
								>
									{m.photo_angle_none_short()}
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
							<Label htmlFor="photo-note">{m.note_optional()}</Label>
							<Input
								id="photo-note"
								value={note}
								onChange={(event) => setNote(event.target.value)}
								maxLength={200}
								disabled={busy}
							/>
						</div>
						<PhotoPicker
							id="photo-file"
							files={files}
							onChange={(next) => void changeFiles(next)}
							multiple
							disabled={busy}
							renderDetails={files.length > 1 ? dateField : undefined}
						/>
					</fieldset>
				</div>

				{/* Outside the scroll area, so it is seen with many photos too. */}
				<div className="space-y-2 px-1 empty:sr-only">
					{busy ? (
						<div className="space-y-1">
							<Progress
								value={status === "preparing" ? 5 : progress}
								aria-label={m.upload_progress()}
							/>
							<p className="text-xs text-muted-foreground">
								{status === "preparing"
									? m.compressing()
									: status === "saving"
										? m.saving()
										: `${progress}%`}
							</p>
						</div>
					) : null}

					{failure ? (
						<div>
							<p role="alert" className="text-sm text-destructive">
								{toSafeErrorMessage(failure.cause, m.upload_failed())}
							</p>
							<SignInLink error={failure.cause} />
						</div>
					) : null}

					{cancelled && !busy ? (
						<p role="status" className="text-sm text-muted-foreground">
							{m.upload_cancelled()}
						</p>
					) : null}
				</div>

				<DialogFooter>
					<Button
						type="button"
						variant="ghost"
						onClick={busy ? cancelUpload : () => handleOpenChange(false)}
						disabled={saving}
					>
						{busy ? m.upload_cancel() : m.cancel()}
					</Button>
					<Button
						type="button"
						onClick={() => void upload()}
						disabled={files.length === 0 || busy || reading > 0}
					>
						{busy ? m.uploading() : m.upload()}
					</Button>
				</DialogFooter>

				{/* Own close button: it has to be disabled while saving. */}
				<DialogClose
					disabled={saving}
					className="absolute top-2 right-2 inline-flex size-10 items-center justify-center rounded-md opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none disabled:opacity-30"
				>
					<XIcon className="size-4" aria-hidden="true" />
					<span className="sr-only">{m.close()}</span>
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}

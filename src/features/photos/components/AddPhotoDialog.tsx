import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { DatePickerField } from "#/components/DatePickerField";
import { PhotoPicker } from "#/components/PhotoPicker";
import { Button } from "#/components/ui/button";
import {
	Dialog,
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
import { compressImage } from "#/lib/image";
import { toSafeErrorMessage } from "#/lib/safe-errors";
import { uploadFileToS3 } from "#/lib/upload";
import { m } from "#/paraglide/messages";
import { photosKeys } from "../queries";
import type { PhotoAngle } from "../schemas";
import { confirmPhotoUpload, requestPhotoUpload } from "../server/photos";

type ContentType = "image/jpeg" | "image/png" | "image/webp" | "image/heic";
type AngleChoice = PhotoAngle | "NONE";

type AddPhotoDialogProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
};

/**
 * Two-step photo dialog: choose and preview a file, then upload it. The date
 * defaults to today and cannot be in the future.
 *
 * @param props.open - Whether the dialog is visible.
 * @param props.onOpenChange - Called when the dialog opens or closes.
 * @returns The add-photo dialog.
 */
export function AddPhotoDialog({ open, onOpenChange }: AddPhotoDialogProps) {
	const [takenOn, setTakenOn] = useState(todayIso());
	const [angle, setAngle] = useState<AngleChoice>("NONE");
	const [note, setNote] = useState("");
	const [files, setFiles] = useState<File[]>([]);
	const [progress, setProgress] = useState(0);
	const [status, setStatus] = useState<
		"idle" | "preparing" | "uploading" | "saving"
	>("idle");
	const [error, setError] = useState<string | null>(null);
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();

	const busy = status !== "idle";

	useEffect(() => {
		// Upload errors are inline only; never keep a stale error for the next open.
		if (!open) setError(null);
	}, [open]);

	const handleOpenChange = (nextOpen: boolean) => {
		// Do not allow closing the dialog while an upload is in flight.
		if (!nextOpen && busy) {
			return;
		}
		if (!nextOpen) setError(null);
		onOpenChange(nextOpen);
	};

	const upload = async () => {
		if (files.length === 0) {
			return;
		}
		setError(null);
		const batch = [...files];
		const uploaded = new Set<File>();

		try {
			setStatus("preparing");
			for (const [index, file] of batch.entries()) {
				setProgress(0);
				const compressed = await compressImage(file);
				const uploadTarget = await requestPhotoUpload({
					data: {
						contentType: compressed.type as ContentType,
						sizeBytes: compressed.size,
					},
				});

				setStatus("uploading");
				await uploadFileToS3(uploadTarget.url, compressed, {
					onProgress: (value) => {
						setProgress(
							Math.round(((index + value / 100) / batch.length) * 100),
						);
					},
				});

				setStatus("saving");
				await confirmPhotoUpload({
					data: {
						key: uploadTarget.key,
						takenOn,
						contentType: compressed.type as ContentType,
						sizeBytes: compressed.size,
						weightEntryId: null,
						angle: angle === "NONE" ? null : angle,
						note: note.trim() ? note.trim() : null,
					},
				});
				uploaded.add(file);
			}

			toast.success(
				batch.length > 1 ? m.photos_uploaded() : m.photo_uploaded(),
			);
			setFiles([]);
			setAngle("NONE");
			setNote("");
			setTakenOn(todayIso());
			onOpenChange(false);
		} catch (uploadError) {
			// Keep only the files that still need uploading so a retry never
			// uploads already-saved photos a second time.
			if (uploaded.size > 0) {
				setFiles((current) => current.filter((file) => !uploaded.has(file)));
			}
			setError(toSafeErrorMessage(uploadError, m.upload_failed()));
		} finally {
			setStatus("idle");
			const userId = session?.user.id;
			if (userId) {
				try {
					await queryClient.invalidateQueries({
						queryKey: photosKeys.list(userId),
					});
				} catch {
					// The upload already succeeded; a refresh failure is not fatal.
				}
			}
		}
	};

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{m.add_photo()}</DialogTitle>
					<DialogDescription>{m.add_photo_description()}</DialogDescription>
				</DialogHeader>

				<div className="max-h-[65vh] space-y-4 overflow-y-auto px-1">
					<fieldset
						disabled={busy}
						className="m-0 min-w-0 space-y-4 border-0 p-0"
					>
						<DatePickerField
							id="photo-date"
							label={m.photo_date()}
							value={takenOn}
							onChange={setTakenOn}
						/>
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
							<Label htmlFor="photo-note">{m.note_optional()}</Label>
							<Input
								id="photo-note"
								value={note}
								onChange={(event) => setNote(event.target.value)}
								maxLength={200}
								disabled={busy}
							/>
						</div>
					</fieldset>
					<PhotoPicker
						id="photo-file"
						files={files}
						onChange={setFiles}
						multiple
						disabled={busy}
					/>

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

					{error ? (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					) : null}
				</div>

				<DialogFooter>
					<Button
						type="button"
						variant="ghost"
						onClick={() => handleOpenChange(false)}
						disabled={busy}
					>
						{m.cancel()}
					</Button>
					<Button
						type="button"
						onClick={() => void upload()}
						disabled={files.length === 0 || busy}
					>
						{busy ? m.uploading() : m.upload()}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

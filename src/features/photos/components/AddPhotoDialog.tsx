import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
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
import { Progress } from "#/components/ui/progress";
import { authClient } from "#/lib/auth-client";
import { todayIso } from "#/lib/dates";
import { compressImage } from "#/lib/image";
import { uploadFileToS3 } from "#/lib/upload";
import { m } from "#/paraglide/messages";
import { photosKeys } from "../queries";
import { confirmPhotoUpload, requestPhotoUpload } from "../server/photos";

type ContentType = "image/jpeg" | "image/png" | "image/webp" | "image/heic";

export type AddPhotoDialogProps = {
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
	const [files, setFiles] = useState<File[]>([]);
	const [progress, setProgress] = useState(0);
	const [status, setStatus] = useState<
		"idle" | "preparing" | "uploading" | "saving"
	>("idle");
	const [error, setError] = useState<string | null>(null);
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();

	const busy = status !== "idle";

	const upload = async () => {
		if (files.length === 0) {
			return;
		}
		setError(null);
		setStatus("preparing");

		try {
			for (const [index, file] of files.entries()) {
				setProgress(0);
				const compressed = await compressImage(file);
				const uploadTarget = await requestPhotoUpload({
					data: {
						contentType: compressed.type as ContentType,
						sizeBytes: compressed.size,
					},
				});

				setStatus("uploading");
				await uploadFileToS3(uploadTarget.url, compressed, (value) => {
					setProgress(Math.round(((index + value / 100) / files.length) * 100));
				});

				setStatus("saving");
				await confirmPhotoUpload({
					data: {
						key: uploadTarget.key,
						takenOn,
						contentType: compressed.type as ContentType,
						sizeBytes: compressed.size,
						weightEntryId: null,
					},
				});
			}

			if (session?.user.id) {
				await queryClient.invalidateQueries({
					queryKey: photosKeys.list(session.user.id),
				});
			}
			toast.success(
				files.length > 1 ? m.photos_uploaded() : m.photo_uploaded(),
			);
			setFiles([]);
			setStatus("idle");
			onOpenChange(false);
		} catch (uploadError) {
			setStatus("idle");
			const message =
				uploadError instanceof Error ? uploadError.message : m.upload_failed();
			setError(message);
			toast.error(message);
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{m.add_photo()}</DialogTitle>
					<DialogDescription>{m.add_photo_description()}</DialogDescription>
				</DialogHeader>

				<div className="max-h-[65vh] space-y-4 overflow-y-auto px-1">
					<DatePickerField
						id="photo-date"
						label={m.photo_date()}
						value={takenOn}
						onChange={setTakenOn}
					/>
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
						onClick={() => onOpenChange(false)}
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

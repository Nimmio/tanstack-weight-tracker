import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Progress } from "#/components/ui/progress";
import { authClient } from "#/lib/auth-client";
import { compressImage } from "#/lib/image";
import { uploadFileToS3 } from "#/lib/upload";
import { photosKeys } from "../queries";
import { confirmPhotoUpload, requestPhotoUpload } from "../server/photos";
import type { PhotoWithUrl } from "../server/photos.service";

const ACCEPTED_TYPES = new Set([
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/heic",
]);

type PhotoUploaderProps = {
	takenOn: string;
	weightEntryId?: string | null;
	onUploaded?: (photo: PhotoWithUrl | { id: string }) => void;
};

/**
 * File input that compresses an image in the browser, uploads it directly to S3
 * with progress, then confirms the upload with the server.
 *
 * @param props.takenOn - The photo's plain date.
 * @param props.weightEntryId - Optional weight entry to link.
 * @param props.onUploaded - Called after a successful confirmation.
 * @returns The uploader UI.
 */
export function PhotoUploader({
	takenOn,
	weightEntryId,
	onUploaded,
}: PhotoUploaderProps) {
	const inputRef = useRef<HTMLInputElement>(null);
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const [preview, setPreview] = useState<string | null>(null);
	const [progress, setProgress] = useState(0);
	const [status, setStatus] = useState<
		"idle" | "preparing" | "uploading" | "saving" | "done"
	>("idle");
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		return () => {
			if (preview) {
				URL.revokeObjectURL(preview);
			}
		};
	}, [preview]);

	const busy =
		status === "preparing" || status === "uploading" || status === "saving";

	const handleFile = async (file: File) => {
		setError(null);
		setProgress(0);

		if (!ACCEPTED_TYPES.has(file.type)) {
			setError("Use a JPEG, PNG, WebP, or HEIC image");
			return;
		}
		if (file.size > 10 * 1024 * 1024) {
			setError("Photo must be 10 MB or smaller");
			return;
		}

		setPreview(URL.createObjectURL(file));
		setStatus("preparing");

		try {
			const compressed = await compressImage(file);
			const upload = await requestPhotoUpload({
				data: {
					contentType: compressed.type as
						| "image/jpeg"
						| "image/png"
						| "image/webp"
						| "image/heic",
					sizeBytes: compressed.size,
				},
			});

			setStatus("uploading");
			await uploadFileToS3(upload.url, compressed, setProgress);

			setStatus("saving");
			const photo = await confirmPhotoUpload({
				data: {
					key: upload.key,
					takenOn,
					contentType: compressed.type as
						| "image/jpeg"
						| "image/png"
						| "image/webp"
						| "image/heic",
					sizeBytes: compressed.size,
					weightEntryId: weightEntryId ?? null,
				},
			});

			setStatus("done");
			if (session?.user.id) {
				await queryClient.invalidateQueries({
					queryKey: photosKeys.list(session.user.id),
				});
			}
			toast.success("Photo uploaded");
			onUploaded?.(photo);
		} catch (uploadError) {
			setStatus("idle");
			const message =
				uploadError instanceof Error ? uploadError.message : "Upload failed";
			setError(message);
			toast.error(message);
		}
	};

	return (
		<div className="space-y-3">
			<label
				htmlFor="photo-file"
				className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-6 text-center transition hover:bg-accent/50"
			>
				<ImagePlus
					className="size-6 text-muted-foreground"
					aria-hidden="true"
				/>
				<span className="text-sm font-medium">Choose a photo</span>
				<span className="text-xs text-muted-foreground">
					JPEG, PNG, WebP, or HEIC up to 10 MB
				</span>
				<input
					ref={inputRef}
					id="photo-file"
					type="file"
					accept="image/jpeg,image/png,image/webp,image/heic"
					className="sr-only"
					disabled={busy}
					onChange={(event) => {
						const file = event.target.files?.[0];
						event.target.value = "";
						if (file) {
							void handleFile(file);
						}
					}}
				/>
			</label>

			{preview ? (
				<img
					src={preview}
					alt="Selected preview"
					className="max-h-56 w-full rounded-lg object-cover"
				/>
			) : null}

			{busy ? (
				<div className="space-y-1">
					<Progress
						value={status === "preparing" ? 5 : progress}
						aria-label="Upload progress"
					/>
					<p className="text-xs text-muted-foreground">
						{status === "preparing"
							? "Compressing..."
							: status === "saving"
								? "Saving..."
								: `${progress}%`}
					</p>
				</div>
			) : null}

			{status === "done" ? (
				<p className="text-sm text-green-700 dark:text-green-400">
					Photo uploaded.
				</p>
			) : null}

			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}
		</div>
	);
}

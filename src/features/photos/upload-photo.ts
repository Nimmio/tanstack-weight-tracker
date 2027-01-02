import { compressImage } from "#/lib/image";
import { assertUploadablePhoto } from "#/lib/s3-keys";
import {
	UPLOAD_STALL_MS,
	UploadError,
	type UploadOptions,
	uploadCancelled,
	uploadFileToS3,
} from "#/lib/upload";
import type { ConfirmUploadInput } from "./schemas";
import { confirmPhotoUpload, requestPhotoUpload } from "./server/photos";
import type { PhotoDto } from "./server/photos.repo";

type ContentType = ConfirmUploadInput["contentType"];

/** Date, weight entry, and tags that are saved with a photo. */
export type PhotoDetails = Omit<
	ConfirmUploadInput,
	"key" | "contentType" | "sizeBytes"
>;

/** `uploading` can be cancelled; `saving` means the server is already working. */
export type UploadPhase = "uploading" | "saving";

/**
 * Keys of uploads that ended before they were confirmed. The server counts them
 * as open for 15 minutes and allows only a few, so the next upload of the same
 * type takes over the key instead of asking for another one.
 */
const unusedKeys = new Map<ContentType, string[]>();

/**
 * Keeps a key for the next upload of the same type.
 *
 * @param contentType - Image type the key was issued for.
 * @param key - Key that was never confirmed.
 */
function rememberKey(contentType: ContentType, key: string): void {
	const keys = unusedKeys.get(contentType) ?? [];
	unusedKeys.set(contentType, [...keys, key]);
}

/**
 * Waits for a server call, but not forever. The call itself keeps running.
 *
 * @param task - The running server call.
 * @param signal - Optional cancel signal.
 * @returns The result of the call.
 * @throws {UploadError} With reason `timeout` after 30 seconds.
 * @throws {DOMException} Named `AbortError` when the signal cancels the wait.
 */
function settleWithin<T>(task: Promise<T>, signal?: AbortSignal): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const cancel = () => reject(uploadCancelled());
		const timer = setTimeout(
			() => reject(new UploadError("timeout", "Server did not answer")),
			UPLOAD_STALL_MS,
		);
		signal?.addEventListener("abort", cancel);
		if (signal?.aborted) cancel();
		task.then(resolve, reject).finally(() => {
			clearTimeout(timer);
			signal?.removeEventListener("abort", cancel);
		});
	});
}

/**
 * Asks the server for an upload URL, taking over an unused key if there is one.
 *
 * @param contentType - Type of the image.
 * @param sizeBytes - Exact size of the image.
 * @param signal - Optional cancel signal.
 * @returns The key and the upload URL.
 */
async function requestUpload(
	contentType: ContentType,
	sizeBytes: number,
	signal?: AbortSignal,
) {
	const reuseKey = unusedKeys.get(contentType)?.pop();
	const request = requestPhotoUpload({
		data: { contentType, sizeBytes, reuseKey },
	});
	try {
		return await settleWithin(request, signal);
	} catch (error) {
		// The answer may still come after giving up; its key is open then.
		request.then(
			({ key }) => rememberKey(contentType, key),
			() => {
				if (reuseKey) rememberKey(contentType, reuseKey);
			},
		);
		throw error;
	}
}

/**
 * Checks a chosen photo and shrinks it for the upload. Keep the result for a
 * retry: the server recognizes an already saved photo by its exact size.
 *
 * @param file - The file the user picked.
 * @returns The file to pass to {@link storePhoto}.
 * @throws {AppError} With code `INVALID` when the type or size is not allowed.
 */
export async function preparePhoto(file: File): Promise<File> {
	assertUploadablePhoto(file.type, file.size);
	return compressImage(file);
}

/**
 * Uploads and confirms an image exactly as it is. No step waits forever.
 *
 * Cancelling works until the `saving` phase. After that the server may already
 * have stored the photo, so the signal is ignored and the real result reported.
 *
 * @param file - An image of an accepted type and size.
 * @param details - Date, weight entry, and tags to save with it. With the same
 * `createdAt` a repeated upload does not add the photo twice.
 * @param options - Progress and phase callbacks, and a cancel signal.
 * @returns The confirmed photo.
 * @throws {UploadError} When the connection fails or a step takes too long.
 * @throws {DOMException} Named `AbortError` when cancelled.
 */
export async function storePhoto(
	file: File,
	details: PhotoDetails,
	{
		onPhase,
		onProgress,
		signal,
	}: UploadOptions & { onPhase?: (phase: UploadPhase) => void } = {},
): Promise<PhotoDto> {
	if (signal?.aborted) throw uploadCancelled();
	const contentType = file.type as ContentType;

	onPhase?.("uploading");
	const upload = await requestUpload(contentType, file.size, signal);
	try {
		await uploadFileToS3(upload.url, file, { onProgress, signal });
		if (signal?.aborted) throw uploadCancelled();
	} catch (error) {
		rememberKey(contentType, upload.key);
		throw error;
	}

	// From here on the key is never reused: the server may be working with it.
	onPhase?.("saving");
	return settleWithin(
		confirmPhotoUpload({
			data: {
				...details,
				key: upload.key,
				contentType,
				sizeBytes: file.size,
				weightEntryId: details.weightEntryId ?? null,
				angle: details.angle ?? null,
				note: details.note ?? null,
			},
		}),
	);
}

/**
 * Prepares, uploads, and confirms a photo for a weight entry. Used after the
 * weight entry already exists, so a failed upload never loses the weight.
 *
 * @param input - The file, its date, and the optional weight entry to link.
 * @returns The confirmed photo.
 */
export async function uploadPhotoFile({
	file,
	...details
}: PhotoDetails & { file: File }): Promise<PhotoDto> {
	return storePhoto(await preparePhoto(file), details);
}

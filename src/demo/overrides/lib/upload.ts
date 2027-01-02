import { keepUpload } from "#/demo/uploads";
import type * as real from "#/lib/upload";
import { uploadCancelled } from "#/lib/upload";

export * from "#/lib/upload";

/**
 * Keeps the file in the browser instead of sending it.
 *
 * @param key - The key that `requestPhotoUpload` returned as the URL.
 * @param file - The prepared image.
 * @param options - Progress callback and cancel signal.
 */
export const uploadFileToS3: typeof real.uploadFileToS3 = async (
	key,
	file,
	{ onProgress, signal } = {},
) => {
	if (signal?.aborted) throw uploadCancelled();
	keepUpload(key, file);
	onProgress?.(100);
};

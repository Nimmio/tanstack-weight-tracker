/** Largest image dimension uploaded from the browser. */
export const MAX_IMAGE_DIMENSION = 1600;

/**
 * Resizes an image so its longest side is at most 1600 px and always re-encodes
 * it through a canvas, which strips EXIF metadata (including GPS) even when no
 * resizing is needed. Falls back to the original file when the browser cannot
 * decode it (for example HEIC).
 *
 * @param file - The selected image file.
 * @returns A re-encoded file, or the original when decoding is not possible.
 */
export async function compressImage(file: File): Promise<File> {
	try {
		const bitmap = await createImageBitmap(file);
		const scale = Math.min(
			1,
			MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height),
		);

		const canvas = document.createElement("canvas");
		canvas.width = Math.round(bitmap.width * scale);
		canvas.height = Math.round(bitmap.height * scale);
		const context = canvas.getContext("2d");
		if (!context) {
			bitmap.close();
			return file;
		}

		context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
		bitmap.close();

		const blob = await new Promise<Blob | null>((resolve) =>
			canvas.toBlob(resolve, file.type || "image/jpeg", 0.85),
		);
		if (!blob) {
			return file;
		}

		return new File([blob], file.name, {
			type: blob.type || file.type,
			lastModified: Date.now(),
		});
	} catch {
		return file;
	}
}

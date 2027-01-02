type Upload = { file: File; url: string };

const uploads = new Map<string, Upload>();

/**
 * Keeps an uploaded file in memory instead of sending it anywhere.
 *
 * @param key - Object key the upload was issued for.
 * @param file - The prepared image.
 */
export function keepUpload(key: string, file: File): void {
	dropUpload(key);
	uploads.set(key, { file, url: URL.createObjectURL(file) });
}

/**
 * Finds an uploaded file.
 *
 * @param key - Object key of the upload.
 * @returns The file and a URL for it, or undefined.
 */
export function findUpload(key: string): Upload | undefined {
	return uploads.get(key);
}

/**
 * Frees the memory of an uploaded file.
 *
 * @param key - Object key of the upload.
 */
export function dropUpload(key: string): void {
	const upload = uploads.get(key);
	if (upload) URL.revokeObjectURL(upload.url);
	uploads.delete(key);
}

/** Frees every uploaded file. */
export function dropAllUploads(): void {
	for (const key of [...uploads.keys()]) dropUpload(key);
}

/**
 * Uploads a file to a presigned S3 URL with progress reporting.
 *
 * @param url - The presigned PUT URL.
 * @param file - The file to upload.
 * @param onProgress - Called with a percentage from 0 to 100.
 * @returns A promise that resolves when the upload finishes.
 */
export function uploadFileToS3(
	url: string,
	file: File,
	onProgress?: (percent: number) => void,
): Promise<void> {
	return new Promise((resolve, reject) => {
		const request = new XMLHttpRequest();
		request.open("PUT", url);
		request.setRequestHeader("Content-Type", file.type);
		request.upload.addEventListener("progress", (event) => {
			if (event.lengthComputable) {
				onProgress?.(Math.round((event.loaded / event.total) * 100));
			}
		});
		request.addEventListener("load", () => {
			if (request.status >= 200 && request.status < 300) {
				onProgress?.(100);
				resolve();
			} else {
				reject(new Error(`Upload failed (${request.status})`));
			}
		});
		request.addEventListener("error", () => reject(new Error("Upload failed")));
		request.send(file);
	});
}

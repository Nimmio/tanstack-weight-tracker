/** Longest time an upload may go without sending another byte. */
export const UPLOAD_STALL_MS = 30_000;

/**
 * Longest wait for the answer after the last byte. Longer than the stall limit
 * because browsers report small files as sent while they still sit in the
 * network buffer.
 */
export const UPLOAD_RESPONSE_MS = 60_000;

/** An upload that did not reach the storage, or that the storage refused. */
export class UploadError extends Error {
	constructor(
		readonly reason: "network" | "timeout" | "rejected",
		message: string,
	) {
		super(message);
		this.name = "UploadError";
	}
}

export type UploadOptions = {
	/** Called with a percentage from 0 to 100. */
	onProgress?: (percent: number) => void;
	/** Cancels the upload; the promise then rejects with an `AbortError`. */
	signal?: AbortSignal;
};

/**
 * Creates the error that a cancelled upload rejects with.
 *
 * @returns A `DOMException` named `AbortError`.
 */
export function uploadCancelled(): DOMException {
	return new DOMException("Upload cancelled", "AbortError");
}

/**
 * Uploads a file to a presigned S3 URL. Gives up when nothing moves for
 * {@link UPLOAD_STALL_MS}, however long the whole upload takes.
 *
 * @param url - The presigned PUT URL.
 * @param file - The file to upload.
 * @param options - Progress callback and cancel signal.
 * @returns A promise that resolves when the upload finishes.
 * @throws {UploadError} When the upload fails, stalls, or is refused.
 * @throws {DOMException} Named `AbortError` when the signal cancels it.
 */
export function uploadFileToS3(
	url: string,
	file: File,
	{ onProgress, signal }: UploadOptions = {},
): Promise<void> {
	return new Promise((resolve, reject) => {
		if (signal?.aborted) {
			reject(uploadCancelled());
			return;
		}

		const request = new XMLHttpRequest();
		let timer: ReturnType<typeof setTimeout> | undefined;
		let sentBytes = 0;
		let allSent = false;
		let finished = false;

		const finish = (error?: Error) => {
			finished = true;
			clearTimeout(timer);
			signal?.removeEventListener("abort", cancel);
			if (error) reject(error);
			else resolve();
		};
		const cancel = () => {
			finish(uploadCancelled());
			request.abort();
		};
		const restartTimer = (limit: number) => {
			clearTimeout(timer);
			timer = setTimeout(() => {
				finish(new UploadError("timeout", "Upload timed out"));
				request.abort();
			}, limit);
		};

		request.open("PUT", url);
		request.setRequestHeader("Content-Type", file.type);
		request.upload.addEventListener("progress", (event) => {
			if (finished) return;
			if (!allSent && event.loaded > sentBytes) {
				sentBytes = event.loaded;
				restartTimer(UPLOAD_STALL_MS);
			}
			if (event.lengthComputable) {
				onProgress?.(Math.round((event.loaded / event.total) * 100));
			}
		});
		request.upload.addEventListener("load", () => {
			if (finished) return;
			allSent = true;
			restartTimer(UPLOAD_RESPONSE_MS);
		});
		request.addEventListener("load", () => {
			if (finished) return;
			if (request.status >= 200 && request.status < 300) {
				onProgress?.(100);
				finish();
			} else {
				finish(
					new UploadError("rejected", `Upload failed (${request.status})`),
				);
			}
		});
		request.addEventListener("error", () => {
			if (!finished) finish(new UploadError("network", "Upload failed"));
		});
		signal?.addEventListener("abort", cancel);

		restartTimer(UPLOAD_STALL_MS);
		request.send(file);
	});
}

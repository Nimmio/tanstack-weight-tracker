import type { SharpOptions } from "sharp";
import { sniffImageType } from "#/lib/image-sniff";
import { logError } from "#/lib/logging";
import {
	buildPhotoThumbKey,
	deleteObject,
	getPhotoObjectBytes,
	putObject,
} from "#/lib/s3";
import { setPhotoThumbKey } from "./photos.repo";

/** Largest thumbnail box in pixels; the aspect ratio is always kept. */
export const THUMB_MAX_WIDTH = 480;
export const THUMB_MAX_HEIGHT = 640;

/** Content type of every generated thumbnail. */
export const THUMB_CONTENT_TYPE = "image/webp";

const THUMB_QUALITY = 75;

/**
 * Decompression-bomb guard. High enough for 48 MP phone photos, low enough to
 * bound the memory a single decode can use.
 */
const MAX_INPUT_PIXELS = 50_000_000;

/** Thumbnails processed at the same time per server process. */
const MAX_CONCURRENT_THUMBNAILS = 2;

/** Ceiling for waiting for a slot plus downloading the original. */
const PREPARE_TIMEOUT_MS = 10_000;

/** Ceiling for storing the finished thumbnail. */
const STORE_TIMEOUT_MS = 5_000;

/** Ceiling for decoding and encoding; libvips aborts the work itself. */
const PROCESS_TIMEOUT_SECONDS = 10;

const SHARP_OPTIONS: SharpOptions = {
	limitInputPixels: MAX_INPUT_PIXELS,
	// Phone photos often carry harmless decoder warnings; only fail on errors.
	failOn: "error",
};

/** Runs a task once a slot is free. */
type Limiter = <T>(task: () => Promise<T>, signal?: AbortSignal) => Promise<T>;

/**
 * Creates a first-in-first-out concurrency limiter.
 *
 * @param maxActive - Number of tasks that may run at the same time.
 * @returns A function that runs a task when a slot is free, and rejects without
 * running it when the signal aborts while it is still queued.
 */
export function createLimiter(maxActive: number): Limiter {
	let active = 0;
	const queue: Array<() => void> = [];

	return async (task, signal) => {
		signal?.throwIfAborted();
		if (active < maxActive) {
			active += 1;
		} else {
			// A finishing task hands its slot over, so `active` stays unchanged.
			await new Promise<void>((resolve, reject) => {
				const start = () => {
					signal?.removeEventListener("abort", cancel);
					resolve();
				};
				const cancel = () => {
					queue.splice(queue.indexOf(start), 1);
					reject(signal?.reason);
				};
				queue.push(start);
				signal?.addEventListener("abort", cancel, { once: true });
			});
		}
		try {
			return await task();
		} finally {
			const next = queue.shift();
			if (next) next();
			else active -= 1;
		}
	};
}

const limitThumbnails = createLimiter(MAX_CONCURRENT_THUMBNAILS);

/**
 * Renders a small WebP version of a photo: upright according to EXIF, never
 * enlarged, and without any metadata such as GPS position.
 *
 * @param input - Bytes of the original photo.
 * @returns The WebP bytes, or null when the input cannot be decoded (for
 * example HEIC, which sharp documents as needing a custom libvips build).
 */
export async function generateThumbnail(
	input: Uint8Array,
): Promise<Uint8Array | null> {
	// libvips also reads SVG, TIFF and more. Only hand it accepted photo types.
	if (sniffImageType(input) === null) return null;

	// Loaded on demand so a missing native binary only costs thumbnails instead
	// of breaking every photo server function at import time.
	const { default: sharp } = await import("sharp");
	try {
		return await sharp(input, SHARP_OPTIONS)
			.autoOrient()
			.resize({
				width: THUMB_MAX_WIDTH,
				height: THUMB_MAX_HEIGHT,
				fit: "inside",
				withoutEnlargement: true,
			})
			.webp({ quality: THUMB_QUALITY })
			.timeout({ seconds: PROCESS_TIMEOUT_SECONDS })
			.toBuffer();
	} catch (error) {
		logError("[photos] Could not render thumbnail:", error);
		return null;
	}
}

/** What happened to one photo in {@link createPhotoThumbnail}. */
export type ThumbnailOutcome = "created" | "undecodable" | "photo-missing";

/**
 * Generates and stores the thumbnail of a committed photo, then records its key
 * on the row. The key is derived from the original's key, so repeating the call
 * overwrites the same object.
 *
 * @param userId - Owner of the photo.
 * @param photo - Photo ID and original object key from the database.
 * @returns The outcome. `photo-missing` means the row was deleted meanwhile, in
 * which case the stored thumbnail is removed again.
 * @throws Error when storage, the database, or a time limit fails.
 */
export async function createPhotoThumbnail(
	userId: string,
	photo: { id: string; s3Key: string },
): Promise<ThumbnailOutcome> {
	const thumbKey = buildPhotoThumbKey(userId, photo.s3Key);
	const signal = AbortSignal.timeout(PREPARE_TIMEOUT_MS);
	const thumbnail = await limitThumbnails(
		async () =>
			generateThumbnail(
				await getPhotoObjectBytes(userId, photo.s3Key, { abortSignal: signal }),
			),
		signal,
	);
	if (!thumbnail) return "undecodable";

	await putObject(userId, thumbKey, thumbnail, THUMB_CONTENT_TYPE, {
		abortSignal: AbortSignal.timeout(STORE_TIMEOUT_MS),
	});
	// If this update throws, the object stays: the commit may still have
	// succeeded, and the orphan cleanup removes it when it did not.
	if (await setPhotoThumbKey(userId, photo.id, thumbKey)) return "created";

	await deleteObject(userId, thumbKey);
	return "photo-missing";
}

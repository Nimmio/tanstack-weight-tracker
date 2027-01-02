import { storePhoto } from "#/features/photos/upload-photo";
import { isAppError } from "#/lib/errors";
import type { Backup } from "./backup-schema";
import { readBackupPhoto } from "./read-backup";
import type { RestoreResult } from "./server/restore.service";

/** Outcome of uploading the photos of a backup. */
export type PhotoRestoreResult = {
	added: number;
	/** Photos that are damaged or were rejected by the server. */
	failed: number;
	/** What stopped the upload early; the remaining photos were not tried. */
	error: unknown;
};

/**
 * Uploads the photos an account does not have yet, one after another so only
 * one image is in memory. A broken photo is skipped. Anything that would also
 * affect the next photo, such as a lost connection or a full account, stops.
 *
 * @param file - The backup archive.
 * @param backup - The parsed backup.
 * @param missing - Photos to upload, as reported by the server.
 * @param onProgress - Called with the number of finished photos.
 * @returns How many photos were added and what went wrong.
 */
export async function restorePhotos(
	file: Blob,
	backup: Backup,
	missing: RestoreResult["missingPhotos"],
	onProgress: (done: number) => void,
): Promise<PhotoRestoreResult> {
	const photosById = new Map(backup.photos?.map((photo) => [photo.id, photo]));
	const result: PhotoRestoreResult = { added: 0, failed: 0, error: null };

	for (const [index, { id, weightEntryId }] of missing.entries()) {
		onProgress(index);
		const photo = photosById.get(id);
		if (!photo) continue;
		try {
			const image = await readBackupPhoto(file, photo);
			if (!image) {
				result.failed += 1;
				continue;
			}
			await storePhoto(image, {
				takenOn: photo.takenOn,
				weightEntryId,
				angle: photo.angle,
				note: photo.note,
				createdAt: photo.createdAt,
			});
			result.added += 1;
		} catch (error) {
			if (!isAppError(error) || error.code !== "INVALID") {
				return { ...result, error };
			}
			result.failed += 1;
		}
	}
	return result;
}

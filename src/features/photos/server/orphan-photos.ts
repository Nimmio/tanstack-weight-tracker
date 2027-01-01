import { findReferencedObjectKeys } from "./photos.repo";

/**
 * Selects stored objects that are older than the cutoff and that no photo row
 * references, neither as original nor as thumbnail.
 *
 * @param objects - Listed objects with their last-modified timestamps.
 * @param cutoff - Objects modified at or after this time are kept.
 * @returns Object keys that are safe to delete.
 */
export async function findOrphanedObjectKeys(
	objects: Array<{ key: string; lastModified: Date | undefined }>,
	cutoff: Date,
): Promise<string[]> {
	const oldKeys = objects
		.filter(
			(object) =>
				object.lastModified !== undefined && object.lastModified < cutoff,
		)
		.map((object) => object.key);
	const referenced = await findReferencedObjectKeys(oldKeys);
	return oldKeys.filter((key) => !referenced.has(key));
}

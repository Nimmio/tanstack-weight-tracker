import { logError } from "#/lib/logging";
import { listPhotosWithoutThumb } from "./photos.repo";
import { createPhotoThumbnail } from "./thumbnails";

/** Totals of one backfill run. */
export type ThumbnailBackfillSummary = {
	processed: number;
	created: number;
	/** Photos without a thumbnail because the image cannot be decoded. */
	undecodable: number;
	/** Photos deleted while the run was working on them. */
	missing: number;
	failed: number;
};

/**
 * Creates thumbnails for all photos that have none. Photos are handled one at a
 * time to keep load low. Finished photos are skipped by the query, so an
 * interrupted run continues where it stopped when started again.
 *
 * @param options - Batch size and an optional callback after each batch.
 * @returns Totals for the run.
 */
export async function backfillThumbnails(
	options: {
		batchSize?: number;
		onBatch?: (summary: ThumbnailBackfillSummary) => void;
	} = {},
): Promise<ThumbnailBackfillSummary> {
	const batchSize = options.batchSize ?? 50;
	const summary: ThumbnailBackfillSummary = {
		processed: 0,
		created: 0,
		undecodable: 0,
		missing: 0,
		failed: 0,
	};

	// The ID cursor moves past failed and undecodable photos, which keep a null
	// thumbKey and would otherwise be selected forever.
	let afterId: string | undefined;
	while (true) {
		const photos = await listPhotosWithoutThumb(batchSize, afterId);
		const last = photos.at(-1);
		if (!last) return summary;

		for (const photo of photos) {
			summary.processed += 1;
			try {
				const outcome = await createPhotoThumbnail(photo.userId, photo);
				if (outcome === "created") summary.created += 1;
				else if (outcome === "undecodable") summary.undecodable += 1;
				else summary.missing += 1;
			} catch (error) {
				summary.failed += 1;
				logError(`[thumbs] Photo ${photo.id} failed:`, error);
			}
		}
		afterId = last.id;
		options.onBatch?.(summary);
	}
}

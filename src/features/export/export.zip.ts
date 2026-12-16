import { Readable } from "node:stream";
import { ZipArchive } from "archiver";
import { getPhotoObjectStream } from "#/lib/s3";
import type { ExportData } from "./export.service";

/**
 * Creates a streaming ZIP containing the export JSON, weights CSV, and photos.
 * Photos are fetched from S3 one at a time and piped into the archive so the
 * whole library is never held in memory.
 *
 * @param userId - The authenticated user's ID.
 * @param data - Collected export data.
 * @returns A Web ReadableStream of ZIP bytes.
 */
export function createExportZipStream(
	userId: string,
	data: ExportData,
): ReadableStream<Uint8Array> {
	const archive = new ZipArchive({ zlib: { level: 6 } });

	void (async () => {
		archive.append(JSON.stringify(data.json, null, 2), {
			name: "weight-tracker.json",
		});
		archive.append(data.csv, { name: "weights.csv" });

		for (const photo of data.photos) {
			const stream = await getPhotoObjectStream(userId, photo.s3Key);
			const consumed = new Promise<void>((resolve, reject) => {
				stream.once("end", resolve);
				stream.once("error", reject);
			});
			archive.append(stream, { name: photo.file });
			await consumed;
		}

		await archive.finalize();
	})().catch((error) => {
		archive.destroy(
			error instanceof Error ? error : new Error("Export failed"),
		);
	});

	return Readable.toWeb(
		archive as unknown as Readable,
	) as ReadableStream<Uint8Array>;
}

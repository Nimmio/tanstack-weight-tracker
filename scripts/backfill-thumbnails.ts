import { prisma } from "../src/db";
import { backfillThumbnails } from "../src/features/photos/server/thumbnail-backfill";
import { logError } from "../src/lib/logging";

/**
 * Generates thumbnails for photos that have none. Safe to interrupt and to run
 * again at any time:
 *
 *   npm run photos:backfill-thumbs
 */
async function main() {
	const summary = await backfillThumbnails({
		onBatch: ({ processed }) =>
			console.info(`[thumbs] ${processed} photos processed`),
	});
	console.info(
		`[thumbs] Done: ${summary.processed} processed, ${summary.created} created, ${summary.undecodable} undecodable, ${summary.missing} deleted meanwhile, ${summary.failed} failed`,
	);
	if (summary.failed > 0) process.exitCode = 1;
}

await main()
	.catch((error) => {
		logError("[thumbs] Failed:", error);
		process.exitCode = 1;
	})
	.finally(async () => {
		await prisma.$disconnect();
	});

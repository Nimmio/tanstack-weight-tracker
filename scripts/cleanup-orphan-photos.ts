import { prisma } from "../src/db";
import { logError } from "../src/lib/logging";
import { deleteObjectsByKeys, listObjects } from "../src/lib/s3";

const maxAgeHours = Number(process.env.ORPHAN_PHOTO_MAX_AGE_HOURS ?? "24");

/**
 * Deletes objects under `users/` that are older than the retention window and
 * have no matching photo row. Run from cron, for example every night.
 *
 * @returns A promise that resolves after the cleanup finishes.
 */
async function main() {
	const expired = await prisma.pendingUpload.deleteMany({
		where: { expiresAt: { lt: new Date() } },
	});
	if (expired.count > 0) {
		console.info(`[cleanup] Removed ${expired.count} expired pending uploads`);
	}

	const cutoff = Date.now() - maxAgeHours * 60 * 60 * 1000;
	const objects = await listObjects("users/");
	const oldKeys = objects
		.filter(
			(object) =>
				object.lastModified !== undefined &&
				object.lastModified.getTime() < cutoff,
		)
		.map((object) => object.key);

	if (oldKeys.length === 0) {
		console.info("[cleanup] No old objects found");
		return;
	}

	const knownRows = await prisma.photo.findMany({
		where: { s3Key: { in: oldKeys } },
		select: { s3Key: true },
	});
	const knownKeys = new Set(knownRows.map((row) => row.s3Key));
	const orphanedKeys = oldKeys.filter((key) => !knownKeys.has(key));

	if (orphanedKeys.length === 0) {
		console.info("[cleanup] No orphaned objects found");
		return;
	}

	await deleteObjectsByKeys(orphanedKeys);
	console.info(`[cleanup] Deleted ${orphanedKeys.length} orphaned objects`);
}

await main()
	.catch((error) => {
		logError("[cleanup] Failed:", error);
		process.exitCode = 1;
	})
	.finally(async () => {
		await prisma.$disconnect();
	});

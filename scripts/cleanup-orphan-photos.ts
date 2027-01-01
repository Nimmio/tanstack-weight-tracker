import { prisma } from "../src/db";
import { findOrphanedObjectKeys } from "../src/features/photos/server/orphan-photos";
import { logError } from "../src/lib/logging";
import { deleteObjectsByKeys, listObjects } from "../src/lib/s3";

const maxAgeHours = Number(process.env.ORPHAN_PHOTO_MAX_AGE_HOURS || "24");

/**
 * Deletes objects under `users/` that are older than the retention window and
 * are not referenced by a photo row as original or thumbnail. Run from cron, for example every night.
 *
 * @returns A promise that resolves after the cleanup finishes.
 */
async function main() {
	// A zero or invalid window would also select uploads still in progress.
	if (!Number.isFinite(maxAgeHours) || maxAgeHours <= 0) {
		throw new Error("ORPHAN_PHOTO_MAX_AGE_HOURS must be a positive number");
	}

	const expired = await prisma.pendingUpload.deleteMany({
		where: { expiresAt: { lt: new Date() } },
	});
	if (expired.count > 0) {
		console.info(`[cleanup] Removed ${expired.count} expired pending uploads`);
	}

	const cutoff = new Date(Date.now() - maxAgeHours * 60 * 60 * 1000);
	const objects = await listObjects("users/");
	const orphanedKeys = await findOrphanedObjectKeys(objects, cutoff);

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

import { prisma } from "#/db";
import { AppError } from "#/lib/errors";

/** Input for recording an issued presigned upload. */
export type PendingUploadInput = {
	s3Key: string;
	contentType: string;
	sizeBytes: number;
	expiresAt: Date;
};

/**
 * Removes expired pending-upload rows for a user. The objects themselves are
 * removed by the orphan-photo cleanup script.
 *
 * @param userId - The authenticated user's ID.
 * @param now - Current time, injectable for tests.
 * @returns Number of rows removed.
 */
export async function deleteExpiredPendingUploads(
	userId: string,
	now: Date = new Date(),
): Promise<number> {
	const result = await prisma.pendingUpload.deleteMany({
		where: { userId, expiresAt: { lt: now } },
	});
	return result.count;
}

/** Per-user upload limits checked when reserving a pending upload. */
export type UploadQuotaLimits = {
	maxPhotos: number;
	maxBytes: number;
	maxPending: number;
};

/**
 * Throws when a new upload would exceed photo count, byte storage, or open
 * pending-upload limits.
 *
 * @param usage - Committed photo count and bytes.
 * @param pending - Open pending upload count and bytes.
 * @param sizeBytes - Declared size of the new upload.
 * @param limits - Per-user limits.
 * @throws {AppError} With code `CONFLICT` when a limit is reached.
 */
export function assertUploadQuota(
	usage: { count: number; bytes: number },
	pending: { count: number; bytes: number },
	sizeBytes: number,
	limits: UploadQuotaLimits,
): void {
	if (
		usage.count + pending.count >= limits.maxPhotos ||
		usage.bytes + pending.bytes + sizeBytes > limits.maxBytes
	) {
		throw new AppError("Storage limit reached", "CONFLICT");
	}
	if (pending.count >= limits.maxPending) {
		throw new AppError(
			"Too many uploads in progress. Finish or cancel the others first.",
			"CONFLICT",
		);
	}
}

/**
 * Re-checks the quota and inserts the pending upload inside one transaction so
 * two concurrent upload requests cannot both pass a stale quota check.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Object key, type, size, and expiry.
 * @param limits - Per-user limits.
 * @throws {AppError} With code `CONFLICT` when a limit is reached.
 */
export async function createPendingUploadWithinQuota(
	userId: string,
	input: PendingUploadInput,
	limits: UploadQuotaLimits,
): Promise<void> {
	const now = new Date(Date.now());
	await prisma.$transaction(async (tx) => {
		// Serialize concurrent quota reservations for the same user by locking
		// the user row; aggregates alone would not stop two transactions from
		// reading the same usage snapshot and both inserting.
		await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId} FOR UPDATE`;
		const photos = await tx.photo.aggregate({
			where: { userId },
			_count: { _all: true },
			_sum: { sizeBytes: true },
		});
		const pending = await tx.pendingUpload.aggregate({
			where: { userId, expiresAt: { gte: now } },
			_count: { _all: true },
			_sum: { sizeBytes: true },
		});
		assertUploadQuota(
			{ count: photos._count._all, bytes: photos._sum.sizeBytes ?? 0 },
			{ count: pending._count._all, bytes: pending._sum.sizeBytes ?? 0 },
			input.sizeBytes,
			limits,
		);
		await tx.pendingUpload.create({ data: { userId, ...input } });
	});
}

/**
 * Finds a pending upload owned by the user.
 *
 * @param userId - The authenticated user's ID.
 * @param key - The object key issued at request time.
 * @returns The pending row, or null.
 */
export async function findPendingUpload(
	userId: string,
	key: string,
): Promise<{ id: string; contentType: string; sizeBytes: number } | null> {
	return prisma.pendingUpload.findFirst({
		where: { userId, s3Key: key, expiresAt: { gte: new Date() } },
		select: { id: true, contentType: true, sizeBytes: true },
	});
}

/**
 * Deletes a pending row after confirmation or rejection.
 *
 * @param userId - The authenticated user's ID.
 * @param key - The object key.
 */
export async function deletePendingUpload(
	userId: string,
	key: string,
): Promise<void> {
	await prisma.pendingUpload.deleteMany({ where: { userId, s3Key: key } });
}

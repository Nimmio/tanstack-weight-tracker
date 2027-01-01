import { prisma } from "#/db";

/**
 * Counts a user's photos and sums their stored size.
 *
 * @param userId - The authenticated user's ID.
 * @returns The photo count and total bytes.
 */
export async function getPhotoUsage(userId: string): Promise<{
	count: number;
	bytes: number;
}> {
	const result = await prisma.photo.aggregate({
		where: { userId },
		_count: { _all: true },
		_sum: { sizeBytes: true },
	});
	return {
		count: result._count._all,
		bytes: result._sum.sizeBytes ?? 0,
	};
}

/**
 * Counts pending uploads and their declared bytes for quota accounting.
 *
 * @param userId - The authenticated user's ID.
 * @param now - Current time, injectable for tests.
 * @returns Pending upload count and total bytes.
 */
export async function getPendingUsage(
	userId: string,
	now: Date = new Date(),
): Promise<{ count: number; bytes: number }> {
	const result = await prisma.pendingUpload.aggregate({
		where: { userId, expiresAt: { gte: now } },
		_count: { _all: true },
		_sum: { sizeBytes: true },
	});
	return {
		count: result._count._all,
		bytes: result._sum.sizeBytes ?? 0,
	};
}

import { prisma } from "#/db";
import { AppError } from "#/lib/errors";
import type {
	ConfirmUploadInput,
	PhotoAngle,
	RelinkPhotosInput,
} from "../schemas";

export type PhotoDto = {
	id: string;
	s3Key: string;
	takenOn: string;
	weightEntryId: string | null;
	angle: PhotoAngle | null;
	note: string | null;
	contentType: string;
	sizeBytes: number;
	createdAt: string;
};

/**
 * Converts a photo row into a serializable DTO.
 *
 * @param row - A database row.
 * @returns The API representation.
 */
function toDto(row: {
	id: string;
	s3Key: string;
	takenOn: Date;
	weightEntryId: string | null;
	angle: PhotoAngle | null;
	note: string | null;
	contentType: string;
	sizeBytes: number;
	createdAt: Date;
}): PhotoDto {
	return {
		id: row.id,
		s3Key: row.s3Key,
		takenOn: row.takenOn.toISOString().slice(0, 10),
		weightEntryId: row.weightEntryId,
		angle: row.angle,
		note: row.note,
		contentType: row.contentType,
		sizeBytes: row.sizeBytes,
		createdAt: row.createdAt.toISOString(),
	};
}

/**
 * Lists a user's photos, newest date first.
 *
 * @param userId - The authenticated user's ID.
 * @returns The user's photos.
 */
export async function listPhotos(userId: string): Promise<PhotoDto[]> {
	const rows = await prisma.photo.findMany({
		where: { userId },
		orderBy: [{ takenOn: "desc" }, { createdAt: "desc" }],
	});
	return rows.map(toDto);
}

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
 * Records an issued presigned upload so it counts toward the quota.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Object key, type, size, and expiry.
 */
export async function createPendingUpload(
	userId: string,
	input: {
		s3Key: string;
		contentType: string;
		sizeBytes: number;
		expiresAt: Date;
	},
): Promise<void> {
	await prisma.pendingUpload.create({ data: { userId, ...input } });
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
	input: {
		s3Key: string;
		contentType: string;
		sizeBytes: number;
		expiresAt: Date;
	},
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

/**
 * Finds one photo owned by the user.
 *
 * @param userId - The authenticated user's ID.
 * @param id - The photo ID.
 * @returns The photo, or null.
 */
export async function findPhoto(userId: string, id: string) {
	const row = await prisma.photo.findFirst({ where: { id, userId } });
	return row ? toDto(row) : null;
}

/**
 * Creates a photo row and consumes its pending-upload row in one transaction.
 * The photo is inserted first and the pending row is deleted only afterwards,
 * so a failed insert rolls back and leaves the pending upload intact instead
 * of stranding an unconfirmable object.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated upload metadata with the promoted object key.
 * @param pendingKey - Original upload key whose pending row is being consumed.
 * @returns The created photo.
 * @throws Error when a linked weight entry belongs to another user or another
 * request already consumed the pending upload.
 */
export async function createPhotoFromPending(
	userId: string,
	input: ConfirmUploadInput & { s3Key: string },
	pendingKey: string,
): Promise<PhotoDto> {
	return prisma.$transaction(async (tx) => {
		if (input.weightEntryId) {
			const entry = await tx.weightEntry.findFirst({
				where: { id: input.weightEntryId, userId },
				select: { id: true },
			});
			if (!entry) {
				throw new AppError("Not found", "NOT_FOUND");
			}
		}

		const row = await tx.photo.create({
			data: {
				userId,
				s3Key: input.s3Key,
				takenOn: new Date(`${input.takenOn}T00:00:00.000Z`),
				contentType: input.contentType,
				sizeBytes: input.sizeBytes,
				weightEntryId: input.weightEntryId ?? null,
				angle: input.angle ?? null,
				note: input.note ?? null,
			},
		});
		const consumed = await tx.pendingUpload.deleteMany({
			where: { userId, s3Key: pendingKey },
		});
		if (consumed.count !== 1) {
			// Roll back the photo row when a concurrent confirmation already
			// consumed the pending upload.
			throw new AppError("Not found", "NOT_FOUND");
		}
		return toDto(row);
	});
}

/**
 * Updates a photo's taken-on date. Scoped by `id` and `userId`.
 *
 * @param userId - The authenticated user's ID.
 * @param id - The photo ID.
 * @param takenOn - The new plain date.
 * @returns The updated photo.
 * @throws Error when the photo does not belong to the user.
 */
export async function updatePhotoDate(
	userId: string,
	id: string,
	input: {
		takenOn: string;
		angle?: PhotoAngle | null;
		note?: string | null;
	},
): Promise<PhotoDto> {
	const data: {
		takenOn: Date;
		angle?: PhotoAngle | null;
		note?: string | null;
	} = { takenOn: new Date(`${input.takenOn}T00:00:00.000Z`) };
	if (input.angle !== undefined) data.angle = input.angle;
	if (input.note !== undefined) data.note = input.note;
	const result = await prisma.photo.updateMany({
		where: { id, userId },
		data,
	});
	if (result.count !== 1) {
		throw new AppError("Not found", "NOT_FOUND");
	}
	const row = await prisma.photo.findFirst({ where: { id, userId } });
	if (!row) {
		throw new AppError("Not found", "NOT_FOUND");
	}
	return toDto(row);
}

/**
 * Re-links photos owned by the user to one of the user's weight entries.
 * Both the photos and the target entry are scoped by `userId`.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Photo IDs and the restored weight entry ID.
 * @returns The number of photos re-linked.
 * @throws Error when the entry or any photo does not belong to the user.
 */
export async function relinkPhotos(
	userId: string,
	input: RelinkPhotosInput,
): Promise<{ linked: number }> {
	const entry = await prisma.weightEntry.findFirst({
		where: { id: input.weightEntryId, userId },
		select: { id: true },
	});
	if (!entry) {
		throw new AppError("Not found", "NOT_FOUND");
	}

	const photoIds = [...new Set(input.photoIds)];
	if (photoIds.length === 0) {
		return { linked: 0 };
	}
	const owned = await prisma.photo.findMany({
		where: { id: { in: photoIds }, userId },
		select: { id: true },
	});
	if (owned.length !== photoIds.length) {
		throw new AppError("Not found", "NOT_FOUND");
	}

	const result = await prisma.photo.updateMany({
		where: { id: { in: photoIds }, userId },
		data: { weightEntryId: input.weightEntryId },
	});
	return { linked: result.count };
}

/**
 * Deletes a photo row. Scoped by `id` and `userId`.
 *
 * @param userId - The authenticated user's ID.
 * @param id - The photo ID.
 * @returns The deleted object key, or null when nothing was deleted.
 */
export async function deletePhotoRow(
	userId: string,
	id: string,
): Promise<string | null> {
	const photo = await prisma.photo.findFirst({
		where: { id, userId },
		select: { s3Key: true },
	});
	if (!photo) {
		return null;
	}

	const result = await prisma.photo.deleteMany({ where: { id, userId } });
	return result.count === 1 ? photo.s3Key : null;
}

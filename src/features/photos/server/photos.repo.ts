import { prisma } from "#/db";
import { AppError } from "#/lib/errors";
import type { ConfirmUploadInput } from "../schemas";

export type PhotoDto = {
	id: string;
	s3Key: string;
	takenOn: string;
	weightEntryId: string | null;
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
	contentType: string;
	sizeBytes: number;
	createdAt: Date;
}): PhotoDto {
	return {
		id: row.id,
		s3Key: row.s3Key,
		takenOn: row.takenOn.toISOString().slice(0, 10),
		weightEntryId: row.weightEntryId,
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
 * Creates a photo row after a confirmed upload.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated upload metadata.
 * @returns The created photo.
 * @throws Error when a linked weight entry belongs to another user.
 */
export async function createPhoto(
	userId: string,
	input: ConfirmUploadInput & { s3Key: string },
): Promise<PhotoDto> {
	if (input.weightEntryId) {
		const entry = await prisma.weightEntry.findFirst({
			where: { id: input.weightEntryId, userId },
			select: { id: true },
		});
		if (!entry) {
			throw new AppError("Not found", "NOT_FOUND");
		}
	}

	const row = await prisma.photo.create({
		data: {
			userId,
			s3Key: input.s3Key,
			takenOn: new Date(`${input.takenOn}T00:00:00.000Z`),
			contentType: input.contentType,
			sizeBytes: input.sizeBytes,
			weightEntryId: input.weightEntryId ?? null,
		},
	});
	return toDto(row);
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
	takenOn: string,
): Promise<PhotoDto> {
	const result = await prisma.photo.updateMany({
		where: { id, userId },
		data: { takenOn: new Date(`${takenOn}T00:00:00.000Z`) },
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

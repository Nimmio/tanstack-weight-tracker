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
	const photoIds = [...new Set(input.photoIds)];
	if (photoIds.length === 0) {
		return { linked: 0 };
	}
	return prisma.$transaction(async (tx) => {
		const entry = await tx.weightEntry.findFirst({
			where: { id: input.weightEntryId, userId },
			select: { id: true },
		});
		if (!entry) {
			throw new AppError("Not found", "NOT_FOUND");
		}

		// A single user-scoped update plus the count check is atomic and rejects
		// the whole batch if any photo disappeared or belongs to another user;
		// throwing rolls the transaction back.
		const result = await tx.photo.updateMany({
			where: { id: { in: photoIds }, userId },
			data: { weightEntryId: input.weightEntryId },
		});
		if (result.count !== photoIds.length) {
			throw new AppError("Not found", "NOT_FOUND");
		}
		return { linked: result.count };
	});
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

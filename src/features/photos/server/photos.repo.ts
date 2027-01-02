import { prisma } from "#/db";
import { lockUserForWrite } from "#/features/weights/server/weights.repo";
import type { Prisma } from "#/generated/prisma/client";
import { AppError } from "#/lib/errors";
import type { PhotoPageCursor } from "../pagination";
import type {
	ConfirmUploadInput,
	PhotoAngle,
	PhotoAngleFilter,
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
 * A photo as loaded for server-side use. `thumbKey` stays on the server; clients
 * only receive the presigned thumbnail URL.
 */
export type PhotoRecord = PhotoDto & { thumbKey: string | null };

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
 * Converts a photo row into a server-side record including its thumbnail key.
 *
 * @param row - A database row.
 * @returns The DTO fields plus `thumbKey`.
 */
function toRecord(
	row: Parameters<typeof toDto>[0] & { thumbKey: string | null },
): PhotoRecord {
	return { ...toDto(row), thumbKey: row.thumbKey };
}

/**
 * Lists a user's photos, newest date first.
 *
 * @param userId - The authenticated user's ID.
 * @returns The user's photos.
 */
export async function listPhotos(userId: string): Promise<PhotoRecord[]> {
	const rows = await prisma.photo.findMany({
		where: { userId },
		orderBy: [{ takenOn: "desc" }, { createdAt: "desc" }],
	});
	return rows.map(toRecord);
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
	return row ? toRecord(row) : null;
}

/**
 * Creates a photo row and consumes its pending-upload row in one transaction.
 * The photo is inserted first and the pending row is deleted only afterwards,
 * so a failed insert rolls back and leaves the pending upload intact instead
 * of stranding an unconfirmable object.
 *
 * A restored photo (`createdAt` is set) that the account already has is not
 * added twice: the existing photo is returned, recognizable by its other key.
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

		const createdAt = input.createdAt ? new Date(input.createdAt) : undefined;
		// The lock makes two restores running side by side see each other's photos.
		if (createdAt) await lockUserForWrite(tx, userId);
		const existing = createdAt
			? await tx.photo.findFirst({
					where: { userId, createdAt, sizeBytes: input.sizeBytes },
				})
			: null;

		const row =
			existing ??
			(await tx.photo.create({
				data: {
					userId,
					s3Key: input.s3Key,
					takenOn: new Date(`${input.takenOn}T00:00:00.000Z`),
					contentType: input.contentType,
					sizeBytes: input.sizeBytes,
					weightEntryId: input.weightEntryId ?? null,
					angle: input.angle ?? null,
					note: input.note ?? null,
					createdAt,
				},
			}));
		const consumed = await tx.pendingUpload.deleteMany({
			// The size too: a slot renewed meanwhile may count less than this photo.
			where: { userId, s3Key: pendingKey, sizeBytes: input.sizeBytes },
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

/** Query for one keyset-paginated page of photos. */
export type PhotoPageQuery = {
	limit: number;
	cursor?: PhotoPageCursor;
	angle?: PhotoAngleFilter;
	from?: string;
	to?: string;
};

/**
 * Lists a page of a user's photos in descending (takenOn, createdAt, id) order.
 * Fetches one look-ahead row beyond `limit` so the caller can tell whether a
 * next page exists without a separate count query.
 *
 * @param userId - The authenticated user's ID.
 * @param query - Page size, optional cursor, and filters.
 * @returns Up to `limit + 1` photos in display order.
 */
export async function listPhotosPage(
	userId: string,
	query: PhotoPageQuery,
): Promise<PhotoRecord[]> {
	const where: Prisma.PhotoWhereInput = { userId };
	if (query.angle === "NONE") {
		where.angle = null;
	} else if (query.angle) {
		where.angle = query.angle;
	}
	if (query.from || query.to) {
		where.takenOn = {};
		if (query.from) {
			where.takenOn.gte = new Date(`${query.from}T00:00:00.000Z`);
		}
		if (query.to) {
			where.takenOn.lte = new Date(`${query.to}T00:00:00.000Z`);
		}
	}
	if (query.cursor) {
		const cursorTakenOn = new Date(`${query.cursor.takenOn}T00:00:00.000Z`);
		const cursorCreatedAt = new Date(query.cursor.createdAt);
		// Keyset pagination over the descending tuple order: every row strictly
		// after the cursor is either on an earlier day, earlier that same day, or
		// on the same day and timestamp with a smaller id.
		where.OR = [
			{ takenOn: { lt: cursorTakenOn } },
			{ takenOn: cursorTakenOn, createdAt: { lt: cursorCreatedAt } },
			{
				takenOn: cursorTakenOn,
				createdAt: cursorCreatedAt,
				id: { lt: query.cursor.id },
			},
		];
	}

	const rows = await prisma.photo.findMany({
		where,
		orderBy: [{ takenOn: "desc" }, { createdAt: "desc" }, { id: "desc" }],
		take: query.limit + 1,
	});
	return rows.map(toRecord);
}

/** One calendar day with photos, used as a chart marker. */
export type PhotoDay = {
	date: string;
	count: number;
	firstPhotoId: string;
};

/**
 * Aggregates a user's photos by taken-on date without loading URLs.
 *
 * @param userId - The authenticated user's ID.
 * @returns Days newest first with count and the first photo in display order.
 */
export async function listPhotoDays(userId: string): Promise<PhotoDay[]> {
	// A user holds at most MAX_PHOTOS_PER_USER rows, so one ordered scan is
	// cheaper and simpler than a GROUP BY plus a per-day lookup for the
	// representative photo ID, and it preserves the exact display ordering.
	const rows = await prisma.photo.findMany({
		where: { userId },
		select: { id: true, takenOn: true },
		orderBy: [{ takenOn: "desc" }, { createdAt: "desc" }, { id: "desc" }],
	});
	const days = new Map<string, PhotoDay>();
	for (const row of rows) {
		const date = row.takenOn.toISOString().slice(0, 10);
		const existing = days.get(date);
		if (existing) {
			existing.count += 1;
		} else {
			days.set(date, { date, count: 1, firstPhotoId: row.id });
		}
	}
	// Map insertion order already follows the takenOn desc scan order.
	return [...days.values()];
}

/**
 * Lists every photo taken on one calendar day for the user.
 *
 * @param userId - The authenticated user's ID.
 * @param date - Plain `YYYY-MM-DD` date.
 * @returns Photos of that day in display order.
 */
export async function listPhotosForDay(
	userId: string,
	date: string,
): Promise<PhotoRecord[]> {
	const rows = await prisma.photo.findMany({
		where: { userId, takenOn: new Date(`${date}T00:00:00.000Z`) },
		orderBy: [{ takenOn: "desc" }, { createdAt: "desc" }, { id: "desc" }],
	});
	return rows.map(toRecord);
}

/** Lightweight photo option for compare pickers, without URLs. */
export type PhotoPickerOption = {
	id: string;
	takenOn: string;
	angle: PhotoAngle | null;
	weightEntryId: string | null;
};

/**
 * Lists lightweight photo metadata for pickers and "has photo" lookups.
 *
 * @param userId - The authenticated user's ID.
 * @returns Photo options newest first, without presigned URLs.
 */
export async function listPhotoPickerOptions(
	userId: string,
): Promise<PhotoPickerOption[]> {
	const rows = await prisma.photo.findMany({
		where: { userId },
		select: { id: true, takenOn: true, angle: true, weightEntryId: true },
		orderBy: [{ takenOn: "desc" }, { createdAt: "desc" }, { id: "desc" }],
	});
	return rows.map((row) => ({
		id: row.id,
		takenOn: row.takenOn.toISOString().slice(0, 10),
		angle: row.angle,
		weightEntryId: row.weightEntryId,
	}));
}

/**
 * Records the thumbnail key of a photo. Scoped by `id` and `userId`.
 *
 * @param userId - Owner of the photo.
 * @param id - The photo ID.
 * @param thumbKey - Server-derived thumbnail key.
 * @returns False when the photo no longer exists.
 */
export async function setPhotoThumbKey(
	userId: string,
	id: string,
	thumbKey: string,
): Promise<boolean> {
	const result = await prisma.photo.updateMany({
		where: { id, userId },
		data: { thumbKey },
	});
	return result.count === 1;
}

/**
 * Lists photos of all users that have no thumbnail, in ID order. For
 * maintenance scripts only; never expose this to a request.
 *
 * @param limit - Maximum number of rows.
 * @param afterId - Only return photos with a greater ID.
 * @returns Photo ID, owner, and original key.
 */
export function listPhotosWithoutThumb(
	limit: number,
	afterId?: string,
): Promise<Array<{ id: string; userId: string; s3Key: string }>> {
	return prisma.photo.findMany({
		where: { thumbKey: null, ...(afterId ? { id: { gt: afterId } } : {}) },
		select: { id: true, userId: true, s3Key: true },
		orderBy: { id: "asc" },
		take: limit,
	});
}

/** Keys per query, well below PostgreSQL's bind parameter limit. */
const KEY_LOOKUP_BATCH = 1000;

/**
 * Finds which object keys are referenced by any photo row, as original or as
 * thumbnail. For maintenance scripts only.
 *
 * @param keys - Object keys to look up.
 * @returns The referenced subset.
 */
export async function findReferencedObjectKeys(
	keys: string[],
): Promise<Set<string>> {
	const referenced = new Set<string>();
	for (let index = 0; index < keys.length; index += KEY_LOOKUP_BATCH) {
		const batch = keys.slice(index, index + KEY_LOOKUP_BATCH);
		const rows = await prisma.photo.findMany({
			where: { OR: [{ s3Key: { in: batch } }, { thumbKey: { in: batch } }] },
			select: { s3Key: true, thumbKey: true },
		});
		for (const row of rows) {
			referenced.add(row.s3Key);
			if (row.thumbKey) referenced.add(row.thumbKey);
		}
	}
	return referenced;
}

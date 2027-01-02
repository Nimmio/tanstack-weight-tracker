import { AppError } from "#/lib/errors";
import { sniffImageType } from "#/lib/image-sniff";
import { logError } from "#/lib/logging";
import {
	ALLOWED_PHOTO_TYPES,
	assertUploadablePhoto,
	buildPhotoKey,
	deleteObject,
	headPhotoObject,
	isUserPhotoOriginalKey,
	isUserThumbKey,
	MAX_BYTES_PER_USER,
	MAX_PHOTOS_PER_USER,
	PENDING_UPLOAD_TTL_SECONDS,
	presignGet,
	presignPut,
	promotePhotoObject,
	readPhotoHeader,
} from "#/lib/s3";
import {
	decodePhotoCursor,
	encodePhotoCursor,
	PHOTO_PAGE_DEFAULT_LIMIT,
} from "../pagination";
import type {
	ConfirmUploadInput,
	ListPhotosForDayInput,
	ListPhotosPageInput,
	PhotoAngle,
	RelinkPhotosInput,
	RequestUploadInput,
	UpdatePhotoDateInput,
} from "../schemas";
import {
	deleteExpiredPendingUploads,
	deletePendingUpload,
	findPendingUpload,
	reservePendingUpload,
} from "./pending-uploads.repo";
import {
	createPhotoFromPending,
	deletePhotoRow,
	findPhoto,
	listPhotoDays,
	listPhotoPickerOptions,
	listPhotosForDay,
	listPhotosPage,
	type PhotoDto,
	type PhotoRecord,
	relinkPhotos,
	updatePhotoDate,
} from "./photos.repo";
import { createPhotoThumbnail, THUMB_CONTENT_TYPE } from "./thumbnails";

/** Maximum number of unconfirmed uploads a user may have open at once. */
export const MAX_PENDING_UPLOADS = 5;

export type PhotoWithUrl = PhotoDto & {
	url: string;
	/** Small derivative for grids; null when the photo has no thumbnail. */
	thumbUrl?: string | null;
};

/**
 * Adds short-lived download URLs for the original and its thumbnail, and drops
 * the internal thumbnail key.
 *
 * @param userId - The authenticated user's ID.
 * @param photo - A photo loaded with a query scoped to the user.
 * @returns The photo as sent to the client.
 */
async function withUrls(
	userId: string,
	{ thumbKey, ...photo }: PhotoRecord,
): Promise<PhotoWithUrl> {
	const [url, thumbUrl] = await Promise.all([
		presignGet(userId, photo.s3Key, photo.contentType),
		// An unexpected key must only cost the thumbnail, not the whole list.
		thumbKey && isUserThumbKey(userId, thumbKey)
			? presignGet(userId, thumbKey, THUMB_CONTENT_TYPE)
			: null,
	]);
	return { ...photo, url, thumbUrl };
}

/**
 * Issues a presigned upload for the given user. The slot is reserved before the
 * URL is signed, so a URL never exists without a counted row.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated content type, size, and optional key to reuse.
 * @returns The reserved key and upload URL.
 * @throws {AppError} With code `CONFLICT` when a limit is reached.
 */
export async function requestUploadForUser(
	userId: string,
	{ reuseKey, ...input }: RequestUploadInput,
) {
	const contentType = assertUploadablePhoto(input.contentType, input.sizeBytes);
	await deleteExpiredPendingUploads(userId);

	const key = await reservePendingUpload(
		userId,
		{
			s3Key: buildPhotoKey(userId, contentType),
			contentType,
			sizeBytes: input.sizeBytes,
			expiresAt: new Date(Date.now() + PENDING_UPLOAD_TTL_SECONDS * 1000),
			reuseKey,
		},
		{
			maxPhotos: MAX_PHOTOS_PER_USER,
			maxBytes: MAX_BYTES_PER_USER,
			maxPending: MAX_PENDING_UPLOADS,
		},
	);
	return presignPut(userId, input, key);
}

/**
 * Cleans up a pending upload and rejects it with a safe error.
 *
 * @param userId - Owner of the upload.
 * @param key - Object key issued at request time.
 * @param code - `NOT_FOUND` or `INVALID`.
 * @param options - Whether the uploaded object should also be removed.
 * @throws {AppError} Always, with the given code.
 */
async function rejectUpload(
	userId: string,
	key: string,
	code: "NOT_FOUND" | "INVALID",
	options: { removeObject?: boolean } = {},
): Promise<never> {
	// Delete the stored object before its pending row so a failed S3 delete
	// leaves a row that can still be retried or cleaned up later.
	if (options.removeObject) {
		await deleteObject(userId, key);
	}
	await deletePendingUpload(userId, key);
	throw new AppError(
		code === "NOT_FOUND" ? "Not found" : "Invalid upload",
		code,
	);
}

/**
 * Removes the copy made while confirming an upload. A failure is only logged:
 * the nightly cleanup removes objects without a photo row.
 *
 * @param userId - Owner of the upload.
 * @param key - Key of the copy.
 */
async function discardCopy(userId: string, key: string): Promise<void> {
	try {
		await deleteObject(userId, key);
	} catch (error) {
		logError("[photos] Failed to clean up promoted object:", error);
	}
}

/**
 * Confirms an upload: the key must be in the user's prefix and the object must
 * exist with an accepted type and size before a database row is created. The
 * thumbnail is best effort: the photo is kept when it cannot be created.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Upload metadata from the client.
 * @returns The created photo.
 */
export async function confirmUploadForUser(
	userId: string,
	input: ConfirmUploadInput,
) {
	if (!isUserPhotoOriginalKey(userId, input.key)) {
		throw new AppError("Not found", "NOT_FOUND");
	}

	const pending = await findPendingUpload(userId, input.key);
	if (!pending) {
		throw new AppError("Not found", "NOT_FOUND");
	}

	let head: Awaited<ReturnType<typeof headPhotoObject>>;
	try {
		head = await headPhotoObject(userId, input.key);
	} catch {
		return rejectUpload(userId, input.key, "NOT_FOUND");
	}
	if (head.ContentType === undefined || head.ContentLength === undefined) {
		return rejectUpload(userId, input.key, "INVALID", { removeObject: true });
	}

	let declared: ConfirmUploadInput["contentType"];
	try {
		declared = assertUploadablePhoto(head.ContentType, head.ContentLength);
	} catch {
		return rejectUpload(userId, input.key, "INVALID", { removeObject: true });
	}

	let header: Uint8Array;
	try {
		header = await readPhotoHeader(userId, input.key);
	} catch {
		return rejectUpload(userId, input.key, "NOT_FOUND");
	}
	const sniffed = sniffImageType(header);
	const extension = input.key.split(".").pop()?.toLowerCase();
	const extensionMatches =
		ALLOWED_PHOTO_TYPES[declared] === extension ||
		(declared === "image/jpeg" && extension === "jpeg");
	if (
		sniffed !== declared ||
		!extensionMatches ||
		pending.contentType !== declared ||
		pending.sizeBytes !== head.ContentLength
	) {
		return rejectUpload(userId, input.key, "INVALID", { removeObject: true });
	}

	// Move the object so the still-valid upload URL cannot overwrite it later.
	// S3 work stays outside the database transaction; cleanup below removes the
	// promoted object if the photo row cannot be committed.
	const confirmedKey = await promotePhotoObject(userId, input.key, declared);
	// Several upload URLs with different sizes can be valid for one reused key, so
	// the file may have been replaced between the checks above and the copy.
	let copiedSize: number | undefined;
	try {
		copiedSize = (await headPhotoObject(userId, confirmedKey)).ContentLength;
	} catch (error) {
		await discardCopy(userId, confirmedKey);
		throw error;
	}
	if (copiedSize !== head.ContentLength) {
		const error = new AppError("Invalid upload", "INVALID");
		logError("[photos] Upload changed during confirmation:", error);
		await discardCopy(userId, confirmedKey);
		await deletePendingUpload(userId, input.key);
		throw error;
	}

	let photo: PhotoDto;
	try {
		photo = await createPhotoFromPending(
			userId,
			{
				...input,
				s3Key: confirmedKey,
				contentType: declared,
				sizeBytes: head.ContentLength,
			},
			input.key,
		);
	} catch (error) {
		await discardCopy(userId, confirmedKey);
		throw error;
	}

	if (photo.s3Key !== confirmedKey) {
		// The account already had this photo, so the new copy is not needed.
		await discardCopy(userId, confirmedKey);
		return photo;
	}

	// Only after the commit: a slow thumbnail must not keep the pending row open,
	// because a client retry in that window would reject the whole upload.
	try {
		await createPhotoThumbnail(userId, photo);
	} catch (error) {
		logError("[photos] Failed to create thumbnail:", error);
	}
	return photo;
}

/**
 * Finds one photo owned by the user.
 *
 * @param userId - The authenticated user's ID.
 * @param id - The photo ID.
 * @returns The photo, or null.
 */
export function findPhotoForUser(userId: string, id: string) {
	return findPhoto(userId, id);
}

/**
 * Changes a photo's date after checking ownership.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Photo ID and new date.
 * @returns The updated photo.
 */
export function updatePhotoDateForUser(
	userId: string,
	input: UpdatePhotoDateInput,
) {
	return updatePhotoDate(userId, input.id, {
		takenOn: input.takenOn,
		angle: input.angle,
		note: input.note,
	});
}

/**
 * Re-links photos to a restored weight entry for the authenticated user.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Photo IDs and the restored weight entry ID.
 * @returns The number of photos re-linked.
 */
export function relinkPhotosForUser(userId: string, input: RelinkPhotosInput) {
	return relinkPhotos(userId, input);
}

/**
 * Deletes the S3 objects (original and thumbnail) and then the database row. Ownership is checked using a
 * scoped query before any S3 call.
 *
 * @param userId - The authenticated user's ID.
 * @param id - The photo ID.
 * @throws Error when the photo does not exist for this user.
 */
export async function removePhotoForUser(
	userId: string,
	id: string,
): Promise<void> {
	const photo = await findPhoto(userId, id);
	if (!photo) {
		throw new AppError("Not found", "NOT_FOUND");
	}

	await deleteObject(userId, photo.s3Key);
	if (photo.thumbKey) await deleteObject(userId, photo.thumbKey);
	const deleted = await deletePhotoRow(userId, id);
	if (!deleted) {
		throw new AppError("Not found", "NOT_FOUND");
	}
}

/** One page of photos with presigned URLs. */
export type PhotoPage = {
	items: PhotoWithUrl[];
	nextCursor: string | null;
};

/**
 * Lists one page of a user's photos with presigned URLs for that page only.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Cursor, page size, and optional filters.
 * @returns The page items and the cursor for the next page, if any.
 * @throws {AppError} With code `BAD_REQUEST` when the cursor is invalid.
 */
export async function listPhotosPageForUser(
	userId: string,
	input: ListPhotosPageInput,
): Promise<PhotoPage> {
	const limit = input.limit ?? PHOTO_PAGE_DEFAULT_LIMIT;
	const cursor = input.cursor ? decodePhotoCursor(input.cursor) : undefined;
	const rows = await listPhotosPage(userId, {
		limit,
		cursor,
		angle: input.angle,
		from: input.from,
		to: input.to,
	});
	const hasMore = rows.length > limit;
	// Drop the look-ahead row before presigning so S3 calls match the page size.
	const pageRows = hasMore ? rows.slice(0, limit) : rows;
	const items = await Promise.all(
		pageRows.map((photo) => withUrls(userId, photo)),
	);
	const last = pageRows.at(-1);
	const nextCursor =
		hasMore && last
			? encodePhotoCursor({
					takenOn: last.takenOn,
					createdAt: last.createdAt,
					id: last.id,
				})
			: null;
	return { items, nextCursor };
}

/**
 * Lists the days that contain photos for the user, without presigned URLs.
 *
 * @param userId - The authenticated user's ID.
 * @returns Day summaries newest first.
 */
export function listPhotoDaysForUser(userId: string) {
	return listPhotoDays(userId);
}

/**
 * Lists all photos of one calendar day with presigned URLs.
 *
 * @param userId - The authenticated user's ID.
 * @param input - The plain `YYYY-MM-DD` date.
 * @returns Photos of that day with presigned URLs.
 */
export async function listPhotosForDayForUser(
	userId: string,
	input: ListPhotosForDayInput,
): Promise<PhotoWithUrl[]> {
	const photos = await listPhotosForDay(userId, input.date);
	return Promise.all(photos.map((photo) => withUrls(userId, photo)));
}

/**
 * Loads one photo owned by the user with a fresh presigned URL.
 *
 * @param userId - The authenticated user's ID.
 * @param id - The photo ID.
 * @returns The photo with its URL.
 * @throws {AppError} With code `NOT_FOUND` when missing or owned by another user.
 */
export async function getPhotoForUser(
	userId: string,
	id: string,
): Promise<PhotoWithUrl> {
	const photo = await findPhoto(userId, id);
	if (!photo) {
		throw new AppError("Not found", "NOT_FOUND");
	}
	return withUrls(userId, photo);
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
export function listPhotoPickerOptionsForUser(
	userId: string,
): Promise<PhotoPickerOption[]> {
	return listPhotoPickerOptions(userId);
}

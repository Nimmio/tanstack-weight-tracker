import { AppError } from "#/lib/errors";
import { sniffImageType } from "#/lib/image-sniff";
import { logError } from "#/lib/logging";
import {
	ALLOWED_PHOTO_TYPES,
	assertUploadablePhoto,
	deleteObject,
	headPhotoObject,
	isUserPhotoKey,
	MAX_BYTES_PER_USER,
	MAX_PHOTOS_PER_USER,
	PENDING_UPLOAD_TTL_SECONDS,
	presignGet,
	presignPut,
	promotePhotoObject,
	readPhotoHeader,
} from "#/lib/s3";
import type {
	ConfirmUploadInput,
	RelinkPhotosInput,
	RequestUploadInput,
	UpdatePhotoDateInput,
} from "../schemas";
import {
	assertUploadQuota,
	createPendingUploadWithinQuota,
	deleteExpiredPendingUploads,
	deletePendingUpload,
	findPendingUpload,
} from "./pending-uploads.repo";
import {
	createPhotoFromPending,
	deletePhotoRow,
	findPhoto,
	listPhotos,
	relinkPhotos,
	updatePhotoDate,
} from "./photos.repo";
import { getPendingUsage, getPhotoUsage } from "./photos.usage";

/** Maximum number of unconfirmed uploads a user may have open at once. */
export const MAX_PENDING_UPLOADS = 5;

export type PhotoWithUrl = Awaited<ReturnType<typeof listPhotos>>[number] & {
	url: string;
};

/**
 * Issues a presigned upload for the given user.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated content type and size.
 * @returns The server-generated key and upload URL.
 */
export async function requestUploadForUser(
	userId: string,
	input: RequestUploadInput,
) {
	await deleteExpiredPendingUploads(userId);
	const limits = {
		maxPhotos: MAX_PHOTOS_PER_USER,
		maxBytes: MAX_BYTES_PER_USER,
		maxPending: MAX_PENDING_UPLOADS,
	};

	const [usage, pending] = await Promise.all([
		getPhotoUsage(userId),
		getPendingUsage(userId),
	]);
	// Fast pre-check avoids signing a URL for an obviously full account; the
	// transactional check below closes the race between concurrent requests.
	assertUploadQuota(usage, pending, input.sizeBytes, limits);

	const upload = await presignPut(userId, input);
	await createPendingUploadWithinQuota(
		userId,
		{
			s3Key: upload.key,
			contentType: input.contentType,
			sizeBytes: input.sizeBytes,
			expiresAt: new Date(Date.now() + PENDING_UPLOAD_TTL_SECONDS * 1000),
		},
		limits,
	);
	return upload;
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
 * Confirms an upload: the key must be in the user's prefix and the object must
 * exist with an accepted type and size before a database row is created.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Upload metadata from the client.
 * @returns The created photo.
 */
export async function confirmUploadForUser(
	userId: string,
	input: ConfirmUploadInput,
) {
	if (!isUserPhotoKey(userId, input.key)) {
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
	try {
		return await createPhotoFromPending(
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
		try {
			await deleteObject(userId, confirmedKey);
		} catch (cleanupError) {
			logError("[photos] Failed to clean up promoted object:", cleanupError);
		}
		throw error;
	}
}

/**
 * Lists a user's photos with short-lived download URLs.
 *
 * @param userId - The authenticated user's ID.
 * @returns Photos with presigned URLs.
 */
export async function listPhotosForUser(
	userId: string,
): Promise<PhotoWithUrl[]> {
	const photos = await listPhotos(userId);
	return Promise.all(
		photos.map(async (photo) => ({
			...photo,
			url: await presignGet(userId, photo.s3Key, photo.contentType),
		})),
	);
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
 * Deletes the S3 object and then the database row. Ownership is checked using a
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
	const deleted = await deletePhotoRow(userId, id);
	if (!deleted) {
		throw new AppError("Not found", "NOT_FOUND");
	}
}

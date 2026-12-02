import { AppError } from "#/lib/errors";
import { sniffImageType } from "#/lib/image-sniff";
import {
	ALLOWED_PHOTO_TYPES,
	assertUploadablePhoto,
	deleteObject,
	headPhotoObject,
	isUserPhotoKey,
	MAX_BYTES_PER_USER,
	MAX_PHOTOS_PER_USER,
	presignGet,
	presignPut,
	readPhotoHeader,
} from "#/lib/s3";
import type {
	ConfirmUploadInput,
	RequestUploadInput,
	UpdatePhotoDateInput,
} from "../schemas";
import {
	createPhoto,
	deletePhotoRow,
	findPhoto,
	getPhotoUsage,
	listPhotos,
	updatePhotoDate,
} from "./photos.repo";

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
	const usage = await getPhotoUsage(userId);
	if (
		usage.count >= MAX_PHOTOS_PER_USER ||
		usage.bytes + input.sizeBytes > MAX_BYTES_PER_USER
	) {
		throw new AppError("Storage limit reached", "CONFLICT");
	}
	return presignPut(userId, input);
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

	let head: Awaited<ReturnType<typeof headPhotoObject>>;
	try {
		head = await headPhotoObject(userId, input.key);
	} catch {
		throw new AppError("Not found", "NOT_FOUND");
	}
	if (head.ContentType === undefined || head.ContentLength === undefined) {
		await deleteObject(userId, input.key);
		throw new AppError("Invalid upload", "INVALID");
	}

	let declared: ConfirmUploadInput["contentType"];
	try {
		declared = assertUploadablePhoto(head.ContentType, head.ContentLength);
	} catch {
		await deleteObject(userId, input.key);
		throw new AppError("Invalid upload", "INVALID");
	}

	let header: Uint8Array;
	try {
		header = await readPhotoHeader(userId, input.key);
	} catch {
		throw new AppError("Not found", "NOT_FOUND");
	}
	const sniffed = sniffImageType(header);
	const extension = input.key.split(".").pop()?.toLowerCase();
	const extensionMatches =
		ALLOWED_PHOTO_TYPES[declared] === extension ||
		(declared === "image/jpeg" && extension === "jpeg");
	if (sniffed !== declared || !extensionMatches) {
		await deleteObject(userId, input.key);
		throw new AppError("Invalid upload", "INVALID");
	}

	return createPhoto(userId, {
		...input,
		s3Key: input.key,
		contentType: declared,
		sizeBytes: head.ContentLength,
	});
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
	return updatePhotoDate(userId, input.id, input.takenOn);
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

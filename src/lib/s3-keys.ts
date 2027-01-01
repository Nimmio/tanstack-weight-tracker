import { AppError } from "./errors";

/** Maximum accepted photo size in bytes. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

/** Maximum number of stored photos per user. */
export const MAX_PHOTOS_PER_USER = 200;

/** Maximum total photo storage per user, in bytes. */
export const MAX_BYTES_PER_USER = 500 * 1024 * 1024;

/** Lifetime of a presigned upload URL, in seconds. */
export const UPLOAD_URL_TTL_SECONDS = 60;

/** Grace period before an unconfirmed upload row is considered expired. */
export const PENDING_UPLOAD_TTL_SECONDS = 15 * 60;

/** Content types the app accepts for progress photos. */
export const ALLOWED_PHOTO_TYPES = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"image/heic": "heic",
} as const;

export type AllowedPhotoType = keyof typeof ALLOWED_PHOTO_TYPES;

/**
 * Builds the only prefix a user may write under.
 *
 * @param userId - The authenticated user's ID.
 * @returns The user's object key prefix.
 */
export function userPhotoPrefix(userId: string): string {
	return `users/${userId}/photos/`;
}

/**
 * Builds the prefix that holds every object for one user, including pending
 * uploads.
 *
 * @param userId - The authenticated user's ID.
 * @returns The user's object prefix.
 */
export function userObjectPrefix(userId: string): string {
	return `users/${userId}/`;
}

/** Exact shape of keys created by {@link buildPhotoKey}. */
export const PHOTO_KEY_PATTERN =
	/^users\/([^/]+)\/photos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|heic)$/;

/**
 * Checks that an object key belongs to the given user.
 *
 * @param userId - The authenticated user's ID.
 * @param key - The S3 object key.
 * @returns True when the key has the exact server-generated shape and user.
 */
export function isUserPhotoKey(userId: string, key: string): boolean {
	const match = PHOTO_KEY_PATTERN.exec(key);
	return match !== null && match[1] === userId;
}

/**
 * Builds a new server-side photo key.
 *
 * @param userId - The authenticated user's ID.
 * @param contentType - An accepted image content type.
 * @returns The object key.
 */
export function buildPhotoKey(
	userId: string,
	contentType: AllowedPhotoType,
): string {
	return `${userPhotoPrefix(userId)}${crypto.randomUUID()}.${ALLOWED_PHOTO_TYPES[contentType]}`;
}

/**
 * Validates a content type and size before a presigned upload is issued.
 *
 * @param contentType - The declared image type.
 * @param sizeBytes - The declared file size.
 * @returns The content type narrowed to an accepted value.
 * @throws Error when the type or size is not allowed.
 */
export function assertUploadablePhoto(
	contentType: string,
	sizeBytes: number,
): AllowedPhotoType {
	if (!(contentType in ALLOWED_PHOTO_TYPES)) {
		throw new AppError("Unsupported image type", "INVALID");
	}
	if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
		throw new AppError("Invalid file size", "INVALID");
	}
	if (sizeBytes > MAX_PHOTO_BYTES) {
		throw new AppError("Photo must be 10 MB or smaller", "INVALID");
	}
	return contentType as AllowedPhotoType;
}

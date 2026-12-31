import { Readable } from "node:stream";
import {
	CopyObjectCommand,
	DeleteObjectCommand,
	DeleteObjectsCommand,
	GetObjectCommand,
	HeadObjectCommand,
	ListObjectsV2Command,
	PutObjectCommand,
	S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "#/env";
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
 * Builds an S3 client for one endpoint. All other settings (region, path-style,
 * credentials) are shared between the browser-facing and internal clients.
 *
 * @param endpoint - Base URL the client sends requests to.
 * @returns A configured S3 client.
 */
function createS3Client(endpoint: string): S3Client {
	return new S3Client({
		endpoint,
		region: env.S3_REGION,
		forcePathStyle: env.S3_FORCE_PATH_STYLE,
		credentials: {
			accessKeyId: env.S3_ACCESS_KEY,
			secretAccessKey: env.S3_SECRET_KEY,
		},
		// The SDK defaults to WHEN_SUPPORTED, which adds an empty-body CRC32
		// checksum to presigned URLs. Garage rejects that checksum and the extra
		// query/headers break browser uploads and CORS preflights.
		requestChecksumCalculation: "WHEN_REQUIRED",
		responseChecksumValidation: "WHEN_REQUIRED",
	});
}

/**
 * Signer client: presigned URLs are handed to the browser, so they must point
 * at the browser-facing S3_ENDPOINT (which is also baked into the CSP).
 */
const presignClient = createS3Client(env.S3_ENDPOINT);

/**
 * Server client: all list/get/head/put/copy/delete commands run in-cluster and
 * use S3_INTERNAL_ENDPOINT when set, falling back to S3_ENDPOINT.
 */
const s3 = createS3Client(env.S3_INTERNAL_ENDPOINT ?? env.S3_ENDPOINT);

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

/**
 * Lists every object under a prefix, following pagination.
 *
 * @param prefix - The object key prefix.
 * @returns Object keys and their last-modified timestamps.
 */
export async function listObjects(
	prefix: string,
): Promise<Array<{ key: string; lastModified: Date | undefined }>> {
	const objects: Array<{ key: string; lastModified: Date | undefined }> = [];
	let continuationToken: string | undefined;

	do {
		const response = await s3.send(
			new ListObjectsV2Command({
				Bucket: env.S3_BUCKET,
				Prefix: prefix,
				ContinuationToken: continuationToken,
			}),
		);
		for (const object of response.Contents ?? []) {
			if (object.Key) {
				objects.push({
					key: object.Key,
					lastModified: object.LastModified,
				});
			}
		}
		continuationToken = response.IsTruncated
			? response.NextContinuationToken
			: undefined;
	} while (continuationToken);

	return objects;
}

/**
 * Deletes a batch of objects.
 *
 * @param keys - Object keys to delete. Callers must scope them to the user or
 * cleanup prefix before calling.
 */
export async function deleteObjectsByKeys(keys: string[]): Promise<void> {
	for (let index = 0; index < keys.length; index += 1000) {
		const batch = keys.slice(index, index + 1000);
		if (batch.length === 0) continue;
		await s3.send(
			new DeleteObjectsCommand({
				Bucket: env.S3_BUCKET,
				Delete: {
					Objects: batch.map((key) => ({ Key: key })),
					Quiet: true,
				},
			}),
		);
	}
}

/**
 * Deletes every object under a user's prefix.
 *
 * @param userId - The authenticated user's ID.
 */
export async function deleteAllUserObjects(userId: string): Promise<void> {
	const objects = await listObjects(userObjectPrefix(userId));
	await deleteObjectsByKeys(objects.map((object) => object.key));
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

/**
 * Creates a presigned PUT URL under the user's own prefix.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Content type and size of the file the client will upload.
 * @returns The generated key and a short-lived upload URL.
 */
export async function presignPut(
	userId: string,
	input: { contentType: string; sizeBytes: number },
): Promise<{ key: string; url: string }> {
	const contentType = assertUploadablePhoto(input.contentType, input.sizeBytes);
	const key = buildPhotoKey(userId, contentType);
	const command = new PutObjectCommand({
		Bucket: env.S3_BUCKET,
		Key: key,
		ContentType: contentType,
		ContentLength: input.sizeBytes,
	});
	const url = await getSignedUrl(presignClient, command, {
		expiresIn: UPLOAD_URL_TTL_SECONDS,
	});
	return { key, url };
}

/**
 * Copies a validated upload to a fresh key and deletes the original. The
 * presigned PUT URL can therefore no longer overwrite the object that the
 * database row points at.
 *
 * @param userId - The authenticated user's ID.
 * @param sourceKey - The validated upload key.
 * @param contentType - The accepted content type.
 * @returns The new, server-only object key.
 * @throws Error when either key is outside the user's prefix.
 */
export async function promotePhotoObject(
	userId: string,
	sourceKey: string,
	contentType: AllowedPhotoType,
): Promise<string> {
	if (!isUserPhotoKey(userId, sourceKey)) {
		throw new AppError("Not found", "NOT_FOUND");
	}

	const destinationKey = buildPhotoKey(userId, contentType);
	await s3.send(
		new CopyObjectCommand({
			Bucket: env.S3_BUCKET,
			CopySource: `${env.S3_BUCKET}/${sourceKey}`,
			Key: destinationKey,
			ContentType: contentType,
			MetadataDirective: "REPLACE",
		}),
	);
	await s3.send(
		new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: sourceKey }),
	);
	return destinationKey;
}

/**
 * Creates a short-lived GET URL after the caller has checked ownership.
 *
 * @param userId - The authenticated user's ID.
 * @param key - The object key from the database.
 * @param contentType - The content type stored in the database.
 * @returns A signed download URL.
 * @throws Error when the key does not belong to the user.
 */
export async function presignGet(
	userId: string,
	key: string,
	contentType: string,
): Promise<string> {
	if (!isUserPhotoKey(userId, key)) {
		throw new AppError("Not found", "NOT_FOUND");
	}

	const safeContentType =
		contentType in ALLOWED_PHOTO_TYPES
			? contentType
			: "application/octet-stream";
	const command = new GetObjectCommand({
		Bucket: env.S3_BUCKET,
		Key: key,
		ResponseContentType: safeContentType,
		ResponseContentDisposition: "inline",
		ResponseCacheControl: "private, max-age=300",
	});
	return getSignedUrl(presignClient, command, { expiresIn: 300 });
}

/**
 * Reads the first bytes of an object the user owns.
 *
 * @param userId - The authenticated user's ID.
 * @param key - The object key.
 * @returns The first 32 bytes.
 * @throws Error when the key does not belong to the user or has no body.
 */
export async function readPhotoHeader(
	userId: string,
	key: string,
): Promise<Uint8Array> {
	if (!isUserPhotoKey(userId, key)) {
		throw new AppError("Not found", "NOT_FOUND");
	}

	const response = await s3.send(
		new GetObjectCommand({
			Bucket: env.S3_BUCKET,
			Key: key,
			Range: "bytes=0-31",
		}),
	);
	if (!response.Body) {
		throw new AppError("Not found", "NOT_FOUND");
	}
	return response.Body.transformToByteArray();
}

/**
 * Streams an object owned by the user for export without buffering the whole
 * photo in memory.
 *
 * @param userId - The authenticated user's ID.
 * @param key - The object key from the database.
 * @returns A Node readable stream of the object body.
 * @throws Error when the key does not belong to the user or has no body.
 */
export async function getPhotoObjectStream(
	userId: string,
	key: string,
): Promise<Readable> {
	if (!isUserPhotoKey(userId, key)) {
		throw new AppError("Not found", "NOT_FOUND");
	}
	const response = await s3.send(
		new GetObjectCommand({
			Bucket: env.S3_BUCKET,
			Key: key,
		}),
	);
	if (!response.Body) {
		throw new AppError("Not found", "NOT_FOUND");
	}
	const webStream = response.Body.transformToWebStream();
	return Readable.fromWeb(
		webStream as import("node:stream/web").ReadableStream<Uint8Array>,
	);
}

/**
 * Checks object metadata after an upload.
 *
 * @param userId - The authenticated user's ID.
 * @param key - The object key to inspect.
 * @returns The object head response.
 * @throws Error when the key does not belong to the user.
 */
export async function headPhotoObject(userId: string, key: string) {
	if (!isUserPhotoKey(userId, key)) {
		throw new AppError("Not found", "NOT_FOUND");
	}

	return s3.send(new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
}

/**
 * Deletes an object owned by the user.
 *
 * @param userId - The authenticated user's ID.
 * @param key - The object key from the database.
 * @throws Error when the key does not belong to the user.
 */
export async function deleteObject(userId: string, key: string): Promise<void> {
	if (!isUserPhotoKey(userId, key)) {
		throw new AppError("Not found", "NOT_FOUND");
	}

	await s3.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
}

import {
	GetObjectCommand,
	PutObjectCommand,
	S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "#/env";
import { AppError } from "./errors";
import {
	ALLOWED_PHOTO_TYPES,
	assertUploadablePhoto,
	buildPhotoKey,
	isUserPhotoKey,
	isUserPhotoOriginalKey,
	UPLOAD_URL_TTL_SECONDS,
} from "./s3-keys";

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
 * Note: S3_ENDPOINT is evaluated when this module is built/loaded, not per
 * request.
 */
export const presignClient = createS3Client(env.S3_ENDPOINT);

/**
 * Server client: all list/get/head/put/copy/delete commands run in-cluster and
 * use S3_INTERNAL_ENDPOINT when set, falling back to S3_ENDPOINT.
 */
export const serverS3Client = createS3Client(
	env.S3_INTERNAL_ENDPOINT ?? env.S3_ENDPOINT,
);

/**
 * Creates a presigned PUT URL under the user's own prefix.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Content type and size of the file the client will upload.
 * @param key - Key that was already reserved for this user. Omit for a new one.
 * @returns The key and a short-lived upload URL.
 * @throws {AppError} With code `NOT_FOUND` when the key is not an original photo
 * key of this user with the matching file extension.
 */
export async function presignPut(
	userId: string,
	input: { contentType: string; sizeBytes: number },
	key?: string,
): Promise<{ key: string; url: string }> {
	const contentType = assertUploadablePhoto(input.contentType, input.sizeBytes);
	if (
		key !== undefined &&
		!(
			isUserPhotoOriginalKey(userId, key) &&
			key.endsWith(`.${ALLOWED_PHOTO_TYPES[contentType]}`)
		)
	) {
		throw new AppError("Not found", "NOT_FOUND");
	}
	const objectKey = key ?? buildPhotoKey(userId, contentType);
	const command = new PutObjectCommand({
		Bucket: env.S3_BUCKET,
		Key: objectKey,
		ContentType: contentType,
		ContentLength: input.sizeBytes,
	});
	const url = await getSignedUrl(presignClient, command, {
		expiresIn: UPLOAD_URL_TTL_SECONDS,
	});
	return { key: objectKey, url };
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

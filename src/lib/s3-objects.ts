import { Readable } from "node:stream";
import {
	CopyObjectCommand,
	DeleteObjectCommand,
	DeleteObjectsCommand,
	GetObjectCommand,
	HeadObjectCommand,
	ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { env } from "#/env";
import { AppError } from "./errors";
import { serverS3Client } from "./s3-client";
import {
	type AllowedPhotoType,
	buildPhotoKey,
	isUserPhotoKey,
	userObjectPrefix,
} from "./s3-keys";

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
		const response = await serverS3Client.send(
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
		await serverS3Client.send(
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
	await serverS3Client.send(
		new CopyObjectCommand({
			Bucket: env.S3_BUCKET,
			CopySource: `${env.S3_BUCKET}/${sourceKey}`,
			Key: destinationKey,
			ContentType: contentType,
			MetadataDirective: "REPLACE",
		}),
	);
	await serverS3Client.send(
		new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: sourceKey }),
	);
	return destinationKey;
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

	const response = await serverS3Client.send(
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
	const response = await serverS3Client.send(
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

	return serverS3Client.send(
		new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key }),
	);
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

	await serverS3Client.send(
		new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }),
	);
}

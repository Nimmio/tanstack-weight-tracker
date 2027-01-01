/**
 * Public barrel for S3 helpers. Kept so every existing `#/lib/s3` import and
 * `vi.mock("#/lib/s3")` continues to resolve to one module.
 */
export { presignGet, presignPut } from "./s3-client";
export {
	ALLOWED_PHOTO_TYPES,
	type AllowedPhotoType,
	assertUploadablePhoto,
	buildPhotoKey,
	buildPhotoThumbKey,
	isUserPhotoKey,
	isUserPhotoOriginalKey,
	isUserThumbKey,
	MAX_BYTES_PER_USER,
	MAX_PHOTO_BYTES,
	MAX_PHOTOS_PER_USER,
	PENDING_UPLOAD_TTL_SECONDS,
	PHOTO_KEY_PATTERN,
	PHOTO_THUMB_SUFFIX,
	UPLOAD_URL_TTL_SECONDS,
	userObjectPrefix,
	userPhotoPrefix,
} from "./s3-keys";
export {
	deleteAllUserObjects,
	deleteObject,
	deleteObjectsByKeys,
	getPhotoObjectBytes,
	getPhotoObjectStream,
	headPhotoObject,
	listObjects,
	promotePhotoObject,
	putObject,
	readPhotoHeader,
} from "./s3-objects";

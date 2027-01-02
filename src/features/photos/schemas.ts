import { z } from "zod";
import { entryDateSchema } from "#/features/weights/schemas";
import { MAX_PHOTO_BYTES, PHOTO_KEY_PATTERN } from "#/lib/s3-keys";
import { idSchema } from "#/lib/validation";
import { PHOTO_PAGE_MAX_LIMIT } from "./pagination";

export const photoContentTypeSchema = z.enum([
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/heic",
]);

/** Optional pose angle tag for a progress photo. */
export const photoAngleSchema = z.enum(["FRONT", "SIDE", "BACK"]);
export type PhotoAngle = z.infer<typeof photoAngleSchema>;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Optional short note on a photo. */
export const photoNoteSchema = z.string().trim().max(200, "Note is too long");

/** Object key in the exact shape the server generates. */
const photoKeySchema = z
	.string()
	.min(1)
	.refine((key) => PHOTO_KEY_PATTERN.test(key), "Unexpected photo key");

/** Client request for a presigned upload. */
export const requestUploadSchema = z.object({
	contentType: photoContentTypeSchema,
	sizeBytes: z
		.number()
		.int()
		.positive()
		.max(MAX_PHOTO_BYTES, "Photo must be 10 MB or smaller"),
	/** Key of an earlier upload that was never confirmed. */
	reuseKey: photoKeySchema.optional(),
});

/** Confirmation sent after the browser uploads directly to S3. */
export const confirmUploadSchema = z.object({
	key: photoKeySchema,
	takenOn: entryDateSchema,
	contentType: photoContentTypeSchema,
	sizeBytes: z.number().int().positive().max(MAX_PHOTO_BYTES),
	weightEntryId: idSchema.nullish(),
	angle: photoAngleSchema.nullish(),
	note: photoNoteSchema.nullish(),
	/** Kept when restoring a backup, so the same photo is recognized again. */
	createdAt: z.iso
		.datetime()
		.refine((value) => new Date(value).getTime() <= Date.now() + DAY_MS)
		.optional(),
});

/** Input for changing a photo's date and optional tags. */
export const updatePhotoDateSchema = z.object({
	id: idSchema,
	takenOn: entryDateSchema,
	angle: photoAngleSchema.nullish(),
	note: photoNoteSchema.nullish(),
});

/** Input for re-linking restored photos to a weight entry. */
export const relinkPhotosSchema = z.object({
	photoIds: z.array(idSchema).min(1).max(200),
	weightEntryId: idSchema,
});

export type RequestUploadInput = z.infer<typeof requestUploadSchema>;
export type ConfirmUploadInput = z.infer<typeof confirmUploadSchema>;
export type UpdatePhotoDateInput = z.infer<typeof updatePhotoDateSchema>;
export type RelinkPhotosInput = z.infer<typeof relinkPhotosSchema>;

/** Angle filter for paged photo lists; `NONE` matches photos without an angle. */
export const photoAngleFilterSchema = z.enum(["FRONT", "SIDE", "BACK", "NONE"]);
export type PhotoAngleFilter = z.infer<typeof photoAngleFilterSchema>;

/** Input for paginated photo listing. */
export const listPhotosPageSchema = z.object({
	cursor: z.string().min(1).max(1024).optional(),
	limit: z.number().int().min(1).max(PHOTO_PAGE_MAX_LIMIT).optional(),
	angle: photoAngleFilterSchema.optional(),
	from: entryDateSchema.optional(),
	to: entryDateSchema.optional(),
});

/** Input for listing all photos taken on one calendar day. */
export const listPhotosForDaySchema = z.object({
	date: entryDateSchema,
});

/** Input for loading a single photo. */
export const getPhotoSchema = z.object({
	id: idSchema,
});

export type ListPhotosPageInput = z.infer<typeof listPhotosPageSchema>;
export type ListPhotosForDayInput = z.infer<typeof listPhotosForDaySchema>;

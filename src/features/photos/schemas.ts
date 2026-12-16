import { z } from "zod";
import { entryDateSchema } from "#/features/weights/schemas";
import { MAX_PHOTO_BYTES, PHOTO_KEY_PATTERN } from "#/lib/s3";

export const photoContentTypeSchema = z.enum([
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/heic",
]);

/** Client request for a presigned upload. */
export const requestUploadSchema = z.object({
	contentType: photoContentTypeSchema,
	sizeBytes: z
		.number()
		.int()
		.positive()
		.max(MAX_PHOTO_BYTES, "Photo must be 10 MB or smaller"),
});

/** Confirmation sent after the browser uploads directly to S3. */
export const confirmUploadSchema = z.object({
	key: z
		.string()
		.min(1)
		.refine((key) => PHOTO_KEY_PATTERN.test(key), "Unexpected photo key"),
	takenOn: entryDateSchema,
	contentType: photoContentTypeSchema,
	sizeBytes: z.number().int().positive().max(MAX_PHOTO_BYTES),
	weightEntryId: z.string().min(1).nullish(),
});

/** Input for changing a photo's date. */
export const updatePhotoDateSchema = z.object({
	id: z.string().min(1),
	takenOn: entryDateSchema,
});

/** Input for re-linking restored photos to a weight entry. */
export const relinkPhotosSchema = z.object({
	photoIds: z.array(z.string().min(1)).min(1).max(200),
	weightEntryId: z.string().min(1),
});

export type RequestUploadInput = z.infer<typeof requestUploadSchema>;
export type ConfirmUploadInput = z.infer<typeof confirmUploadSchema>;
export type UpdatePhotoDateInput = z.infer<typeof updatePhotoDateSchema>;
export type RelinkPhotosInput = z.infer<typeof relinkPhotosSchema>;

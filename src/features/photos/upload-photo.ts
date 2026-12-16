import { compressImage } from "#/lib/image";
import { uploadFileToS3 } from "#/lib/upload";
import type { PhotoAngle } from "./schemas";
import { confirmPhotoUpload, requestPhotoUpload } from "./server/photos";

const ACCEPTED_TYPES = new Set([
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/heic",
]);

/**
 * Compresses, uploads, and confirms a photo for a weight entry. Used after the
 * weight entry already exists, so a failed upload never loses the weight.
 *
 * @param input - The file, its date, and the optional weight entry to link.
 * @returns The confirmed photo.
 * @throws Error when the file type or size is invalid.
 */
export async function uploadPhotoFile(input: {
	file: File;
	takenOn: string;
	weightEntryId?: string | null;
	angle?: PhotoAngle | null;
	note?: string | null;
}) {
	const { file } = input;
	if (!ACCEPTED_TYPES.has(file.type)) {
		throw new Error("Use a JPEG, PNG, WebP, or HEIC image");
	}
	if (file.size > 10 * 1024 * 1024) {
		throw new Error("Photo must be 10 MB or smaller");
	}

	const compressed = await compressImage(file);
	const contentType = compressed.type as
		| "image/jpeg"
		| "image/png"
		| "image/webp"
		| "image/heic";
	const upload = await requestPhotoUpload({
		data: { contentType, sizeBytes: compressed.size },
	});

	await uploadFileToS3(upload.url, compressed);

	return confirmPhotoUpload({
		data: {
			key: upload.key,
			takenOn: input.takenOn,
			contentType,
			sizeBytes: compressed.size,
			weightEntryId: input.weightEntryId ?? null,
			angle: input.angle ?? null,
			note: input.note ?? null,
		},
	});
}

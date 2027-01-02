import { compressImage } from "#/lib/image";
import { uploadFileToS3 } from "#/lib/upload";
import type { ConfirmUploadInput, PhotoAngle } from "./schemas";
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

	const { file: _file, ...details } = input;
	return storePhoto(await compressImage(file), details);
}

/**
 * Uploads and confirms an image exactly as it is.
 *
 * @param file - An image of an accepted type and size.
 * @param details - Date, weight entry, and tags to save with it.
 * @returns The confirmed photo.
 */
export async function storePhoto(
	file: File,
	details: Omit<ConfirmUploadInput, "key" | "contentType" | "sizeBytes">,
) {
	const contentType = file.type as ConfirmUploadInput["contentType"];
	const upload = await requestPhotoUpload({
		data: { contentType, sizeBytes: file.size },
	});

	await uploadFileToS3(upload.url, file);

	return confirmPhotoUpload({
		data: {
			...details,
			key: upload.key,
			contentType,
			sizeBytes: file.size,
			weightEntryId: details.weightEntryId ?? null,
			angle: details.angle ?? null,
			note: details.note ?? null,
		},
	});
}

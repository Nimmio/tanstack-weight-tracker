import type { AllowedPhotoType } from "./s3";

/**
 * Detects an image type from its leading bytes.
 *
 * @param bytes - At least the first 32 bytes of the file.
 * @returns The detected content type, or null when unknown.
 */
export function sniffImageType(bytes: Uint8Array): AllowedPhotoType | null {
	const startsWith = (sig: number[], offset = 0) =>
		sig.every((byte, index) => bytes[offset + index] === byte);
	const ascii = (start: number, end: number) =>
		String.fromCharCode(...bytes.slice(start, end));

	if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
	if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
		return "image/png";
	}
	if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
	if (
		ascii(4, 8) === "ftyp" &&
		["heic", "heix", "hevc", "mif1", "msf1"].includes(ascii(8, 12))
	) {
		return "image/heic";
	}
	return null;
}

import { isValidIsoDate, todayIso } from "#/lib/dates";

/** EXIF sits in the first segments of a JPEG, so the image data is not needed. */
const JPEG_HEAD_BYTES = 256 * 1024;
/** Real directories hold a few dozen fields; more means a broken file. */
const MAX_IFD_ENTRIES = 512;
const EARLIEST_DATE = "2000-01-01";
/** `Exif\0\0`, which precedes the TIFF header. */
const EXIF_MARKER = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00];
const EXIF_IFD_TAG = 0x8769;
const DATE_ORIGINAL_TAG = 0x9003;
const ASCII_TYPE = 2;
/** Length of `YYYY:MM:DD HH:MM:SS`. */
const DATE_LENGTH = 19;

/**
 * Reads the raw DateTimeOriginal text from a TIFF block. Offsets in the block
 * count from its header, and every read is checked against its length.
 *
 * @param tiff - The bytes from the TIFF header to the end of the file.
 * @returns The 19 characters of the field, or null when it cannot be reached.
 */
function readDateOriginal(tiff: Uint8Array): string | null {
	const order = String.fromCharCode(...tiff.subarray(0, 2));
	if (tiff.length < 8 || (order !== "II" && order !== "MM")) {
		return null;
	}
	const little = order === "II";
	const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
	const u16 = (at: number) => view.getUint16(at, little);
	const u32 = (at: number) => view.getUint32(at, little);
	if (u16(2) !== 42) {
		return null;
	}

	/** Returns the position of a field's 12-byte entry in one directory. */
	const findEntry = (ifd: number, tag: number) => {
		if (ifd + 2 > tiff.length) {
			return null;
		}
		const count = Math.min(u16(ifd), MAX_IFD_ENTRIES);
		for (let index = 0; index < count; index++) {
			const entry = ifd + 2 + index * 12;
			if (entry + 12 > tiff.length) {
				return null;
			}
			if (u16(entry) === tag) {
				return entry;
			}
		}
		return null;
	};

	const pointer = findEntry(u32(4), EXIF_IFD_TAG);
	if (pointer === null) {
		return null;
	}
	const field = findEntry(u32(pointer + 8), DATE_ORIGINAL_TAG);
	if (
		field === null ||
		u16(field + 2) !== ASCII_TYPE ||
		u32(field + 4) < DATE_LENGTH
	) {
		return null;
	}
	const start = u32(field + 8);
	if (start + DATE_LENGTH > tiff.length) {
		return null;
	}
	return String.fromCharCode(...tiff.subarray(start, start + DATE_LENGTH));
}

/**
 * Turns the EXIF date text into a plain date within the accepted span.
 *
 * @param text - `YYYY:MM:DD HH:MM:SS` as written by the camera.
 * @param today - The latest accepted date.
 * @returns The plain date, or null when malformed or implausible.
 */
function toPlainDate(text: string, today: string): string | null {
	const match = /^(\d{4}):(\d{2}):(\d{2}) \d{2}:\d{2}:\d{2}$/.exec(text);
	if (!match) {
		return null;
	}
	const date = `${match[1]}-${match[2]}-${match[3]}`;
	return isValidIsoDate(date) && date >= EARLIEST_DATE && date <= today
		? date
		: null;
}

/** Capture date from EXIF DateTimeOriginal, or null when missing or implausible. */
export function parseExifDate(
	bytes: Uint8Array,
	today: string = todayIso(),
): string | null {
	// HEIC also names its EXIF item "Exif", so later matches must be tried too.
	for (
		let at = bytes.indexOf(EXIF_MARKER[0]);
		at !== -1;
		at = bytes.indexOf(EXIF_MARKER[0], at + 1)
	) {
		if (!EXIF_MARKER.every((byte, index) => bytes[at + index] === byte)) {
			continue;
		}
		const text = readDateOriginal(bytes.subarray(at + EXIF_MARKER.length));
		const date = text === null ? null : toPlainDate(text, today);
		if (date !== null) {
			return date;
		}
	}
	return null;
}

/** Reads the capture date of a JPEG or HEIC file; other types return null. Never throws. */
export async function readPhotoDate(file: File): Promise<string | null> {
	try {
		let source: Blob;
		if (file.type === "image/jpeg") {
			source = file.slice(0, JPEG_HEAD_BYTES);
		} else if (file.type === "image/heic" || file.type === "image/heif") {
			source = file;
		} else {
			return null;
		}
		return parseExifDate(new Uint8Array(await source.arrayBuffer()));
	} catch {
		return null;
	}
}

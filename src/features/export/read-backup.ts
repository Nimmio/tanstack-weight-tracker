import { inflateSync, strFromU8 } from "fflate";
import { MAX_PHOTO_BYTES } from "#/lib/s3-keys";
import { type Backup, type BackupPhoto, backupSchema } from "./backup-schema";

const BACKUP_FILE = "weight-tracker.json";
/** Far above a full account; stops a manipulated archive from filling memory. */
const MAX_JSON_BYTES = 50 * 1024 * 1024;

const END_SIGNATURE = 0x06054b50;
const END_LENGTH = 22;
/** The end record can be followed by a comment of up to 65,535 bytes. */
const MAX_END_LENGTH = END_LENGTH + 0xffff;
const ENTRY_SIGNATURE = 0x02014b50;
const ENTRY_LENGTH = 46;
const LOCAL_LENGTH = 30;
const DEFLATE = 8;

/**
 * Reads a byte range of a file.
 *
 * @param file - The file.
 * @param start - First byte.
 * @param end - Byte after the last one.
 * @returns A view of the bytes.
 */
async function readRange(
	file: Blob,
	start: number,
	end: number,
): Promise<DataView<ArrayBuffer>> {
	return new DataView(await file.slice(start, end).arrayBuffer());
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
	let value = index;
	for (let bit = 0; bit < 8; bit += 1) {
		value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
	}
	return value;
});

/**
 * Calculates the CRC-32 checksum used in ZIP files.
 *
 * @param bytes - The data.
 * @returns The unsigned checksum.
 */
function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of bytes) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff];
	return ~crc >>> 0;
}

/**
 * Unpacks one file from an export. It is located through the archive's
 * directory, so hundreds of megabytes of photos are never read at once.
 *
 * @param file - The chosen archive.
 * @param path - Path inside the archive.
 * @param maxBytes - Largest accepted unpacked size.
 * @returns The unpacked bytes.
 * @throws Error when the file is no archive, lacks the path, or is damaged.
 */
async function unpack(
	file: Blob,
	path: string,
	maxBytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
	const tail = await readRange(
		file,
		Math.max(0, file.size - MAX_END_LENGTH),
		file.size,
	);
	let end = tail.byteLength - END_LENGTH;
	while (end >= 0 && tail.getUint32(end, true) !== END_SIGNATURE) end -= 1;
	if (end < 0) throw new Error("Not a ZIP archive");

	const directoryStart = tail.getUint32(end + 16, true);
	const directory = await readRange(
		file,
		directoryStart,
		directoryStart + tail.getUint32(end + 12, true),
	);
	let at = 0;
	while (directory.getUint32(at, true) === ENTRY_SIGNATURE) {
		const nameLength = directory.getUint16(at + 28, true);
		const name = strFromU8(
			new Uint8Array(directory.buffer, at + ENTRY_LENGTH, nameLength),
		);
		if (name === path) break;
		at +=
			ENTRY_LENGTH +
			nameLength +
			directory.getUint16(at + 30, true) +
			directory.getUint16(at + 32, true);
	}

	const method = directory.getUint16(at + 10, true);
	const checksum = directory.getUint32(at + 16, true);
	const packedSize = directory.getUint32(at + 20, true);
	const size = directory.getUint32(at + 24, true);
	const localStart = directory.getUint32(at + 42, true);
	if (method !== DEFLATE || size > maxBytes) {
		throw new Error("Unsupported archive");
	}

	const local = await readRange(file, localStart, localStart + LOCAL_LENGTH);
	const dataStart =
		localStart +
		LOCAL_LENGTH +
		local.getUint16(26, true) +
		local.getUint16(28, true);
	const packed = await readRange(file, dataStart, dataStart + packedSize);
	// The fixed output buffer also limits what a manipulated archive can unpack.
	const out = new Uint8Array(size);
	const bytes = inflateSync(new Uint8Array(packed.buffer), { out });
	if (bytes.length !== size || crc32(out) !== checksum) {
		throw new Error("Damaged archive");
	}
	return out;
}

/**
 * Reads and validates a ZIP made by "Download all data".
 *
 * @param file - The chosen file.
 * @returns The restorable data, or null when the file is not a valid backup.
 */
export async function readBackup(file: Blob): Promise<Backup | null> {
	try {
		const json = strFromU8(await unpack(file, BACKUP_FILE, MAX_JSON_BYTES));
		const result = backupSchema.safeParse(JSON.parse(json));
		return result.success ? result.data : null;
	} catch {
		return null;
	}
}

/**
 * Reads the image of one photo from a backup.
 *
 * @param file - The backup archive.
 * @param photo - The photo's entry in the backup.
 * @returns The image, or null when it is missing or damaged.
 * @throws DOMException when the archive itself can no longer be read.
 */
export async function readBackupPhoto(
	file: Blob,
	photo: BackupPhoto,
): Promise<File | null> {
	try {
		const bytes = await unpack(file, photo.file, MAX_PHOTO_BYTES);
		return new File([bytes], photo.id, { type: photo.contentType });
	} catch (error) {
		if (error instanceof DOMException) throw error;
		return null;
	}
}

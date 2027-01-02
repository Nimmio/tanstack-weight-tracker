import { describe, expect, it } from "vitest";
import { parseExifDate, readPhotoDate } from "./exif-date";

const TODAY = "2026-06-15";
const MARCH = "2026:03:14 08:30:00";

type Options = {
	date?: string;
	little?: boolean;
	exifPointer?: number;
	prefix?: number[];
};

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** Builds `Exif\0\0`, a TIFF header, IFD0 with the Exif pointer and the Exif IFD. */
function exif({
	date = MARCH,
	little = true,
	exifPointer = 26,
	prefix = [0xff, 0xd8, 0xff, 0xe1, 0x00, 0x50],
}: Options = {}): Uint8Array {
	const u16 = (value: number) =>
		little ? [value & 0xff, value >> 8] : [value >> 8, value & 0xff];
	const u32 = (value: number) => {
		const bytes = [0, 8, 16, 24].map((shift) => (value >>> shift) & 0xff);
		return little ? bytes : bytes.reverse();
	};
	const entry = (tag: number, type: number, count: number, value: number) => [
		...u16(tag),
		...u16(type),
		...u32(count),
		...u32(value),
	];
	return new Uint8Array([
		...prefix,
		...ascii("Exif\0\0"),
		// Header (8 bytes), IFD0 (18), Exif IFD (18), then the date at offset 44.
		...ascii(little ? "II" : "MM"),
		...u16(42),
		...u32(8),
		...u16(1),
		...entry(0x8769, 4, 1, exifPointer),
		...u32(0),
		...u16(1),
		...entry(0x9003, 2, 20, 44),
		...u32(0),
		...ascii(`${date}\0`),
	]);
}

/** An `ftyp` box, the item type `Exif` and the item payload, as in HEIC. */
function heic(): Uint8Array {
	return exif({
		prefix: [
			...[0, 0, 0, 24],
			...ascii("ftypheic"),
			...[0, 0, 0, 0],
			...ascii("mif1heic"),
			// The item name alone looks like the marker but has no TIFF header.
			...ascii("infeExif\0\0\0\0mdat"),
			...[0, 0, 0, 6],
		],
	});
}

describe("parseExifDate", () => {
	it.each([true, false])("reads the date (little endian: %s)", (little) => {
		expect(parseExifDate(exif({ little }), TODAY)).toBe("2026-03-14");
	});

	it("reads rebuilt HEIC bytes with a misleading first match", () => {
		expect(parseExifDate(heic(), TODAY)).toBe("2026-03-14");
	});

	it("accepts the limits of the valid span", () => {
		expect(parseExifDate(exif({ date: "2000:01:01 00:00:00" }), TODAY)).toBe(
			"2000-01-01",
		);
		expect(parseExifDate(exif({ date: "2026:06:15 23:59:59" }), TODAY)).toBe(
			TODAY,
		);
	});

	it.each([
		["zeros", "0000:00:00 00:00:00"],
		["future", "2026:06:16 10:00:00"],
		["before 2000", "1999:12:31 10:00:00"],
		["impossible day", "2026:02:30 10:00:00"],
		["wrong form", "2026-03-14 08:30:00"],
	])("rejects %s", (_name, date) => {
		expect(parseExifDate(exif({ date }), TODAY)).toBeNull();
	});

	it("returns null for every truncated length", () => {
		const bytes = exif();
		// Only the trailing NUL may be missing.
		for (let length = 0; length < bytes.length - 1; length++) {
			expect(parseExifDate(bytes.subarray(0, length), TODAY)).toBeNull();
		}
	});

	it("returns null for a pointer outside the file", () => {
		expect(parseExifDate(exif({ exifPointer: 0xfffffff0 }), TODAY)).toBeNull();
	});

	it("returns null without EXIF data", () => {
		expect(
			parseExifDate(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), TODAY),
		).toBeNull();
	});
});

describe("readPhotoDate", () => {
	const file = (bytes: Uint8Array, type: string) =>
		new File([bytes as Uint8Array<ArrayBuffer>], "photo", { type });

	it.each(["image/jpeg", "image/heic", "image/heif"])(
		"reads %s files",
		async (type) => {
			await expect(readPhotoDate(file(exif(), type))).resolves.toBe(
				"2026-03-14",
			);
		},
	);

	it.each(["image/png", "image/webp"])("ignores %s files", async (type) => {
		await expect(readPhotoDate(file(exif(), type))).resolves.toBeNull();
	});

	it("only looks at the first 256 KB of a JPEG", async () => {
		const late = exif({ prefix: new Array(256 * 1024).fill(0) });

		await expect(readPhotoDate(file(late, "image/jpeg"))).resolves.toBeNull();
		await expect(readPhotoDate(file(late, "image/heic"))).resolves.toBe(
			"2026-03-14",
		);
	});

	it("never throws when the file cannot be read", async () => {
		const broken = file(exif(), "image/jpeg");
		broken.slice = () => {
			throw new Error("gone");
		};

		await expect(readPhotoDate(broken)).resolves.toBeNull();
	});
});

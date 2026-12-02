import { describe, expect, it } from "vitest";
import { sniffImageType } from "./image-sniff";

/**
 * Builds a byte array padded to 32 bytes so the sniffer sees a realistic
 * header length.
 *
 * @param bytes - The signature bytes.
 * @returns A 32-byte array.
 */
function header(bytes: number[]): Uint8Array {
	return Uint8Array.from([...bytes, ...Array(32).fill(0)]).slice(0, 32);
}

/**
 * Builds a byte array from ASCII text padded to 32 bytes.
 *
 * @param text - The header text.
 * @returns A 32-byte array.
 */
function textHeader(text: string): Uint8Array {
	return header([...text].map((char) => char.charCodeAt(0)));
}

describe("sniffImageType", () => {
	it("detects JPEG", () => {
		expect(sniffImageType(header([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
	});

	it("detects PNG", () => {
		expect(
			sniffImageType(header([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
		).toBe("image/png");
	});

	it("detects WebP", () => {
		const bytes = textHeader("RIFF");
		bytes.set(textHeader("WEBP").slice(0, 4), 8);
		expect(sniffImageType(bytes)).toBe("image/webp");
	});

	it("detects HEIC", () => {
		const bytes = textHeader("\0\0\0\0ftypheic");
		expect(sniffImageType(bytes)).toBe("image/heic");
	});

	it("returns null for HTML", () => {
		expect(
			sniffImageType(textHeader("<html><body>hi</body></html>")),
		).toBeNull();
	});
});

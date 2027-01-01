// @vitest-environment node
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	getBytes: vi.fn(),
	put: vi.fn(),
	delete: vi.fn(),
	setPhotoThumbKey: vi.fn(),
}));

vi.mock("#/lib/s3", async () => ({
	...(await vi.importActual<typeof import("#/lib/s3-keys")>("#/lib/s3-keys")),
	getPhotoObjectBytes: mocks.getBytes,
	putObject: mocks.put,
	deleteObject: mocks.delete,
}));
vi.mock("./photos.repo", () => ({
	setPhotoThumbKey: mocks.setPhotoThumbKey,
}));

import {
	createLimiter,
	createPhotoThumbnail,
	generateThumbnail,
} from "./thumbnails";

/**
 * Creates a plain test image.
 *
 * @param width - Width in pixels.
 * @param height - Height in pixels.
 * @returns A sharp pipeline to encode.
 */
function image(width: number, height: number) {
	return sharp({
		create: { width, height, channels: 3, background: "#336699" },
	});
}

describe("generateThumbnail", () => {
	beforeEach(() => {
		vi.spyOn(console, "error").mockImplementation(() => {});
	});
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("fits the image into the box as WebP", async () => {
		const thumb = await generateThumbnail(
			await image(2000, 1000).jpeg().toBuffer(),
		);

		expect(await sharp(thumb as Uint8Array).metadata()).toMatchObject({
			format: "webp",
			width: 480,
			height: 240,
		});
	});

	it("does not enlarge small images", async () => {
		const thumb = await generateThumbnail(
			await image(100, 50).png().toBuffer(),
		);

		expect(await sharp(thumb as Uint8Array).metadata()).toMatchObject({
			width: 100,
			height: 50,
		});
	});

	it("applies the EXIF orientation and strips metadata", async () => {
		const input = await image(1600, 1200)
			.withExif({ IFD0: { Copyright: "secret" } })
			.withMetadata({ orientation: 6 })
			.jpeg()
			.toBuffer();
		expect((await sharp(input).metadata()).orientation).toBe(6);

		const metadata = await sharp(
			(await generateThumbnail(input)) as Uint8Array,
		).metadata();

		expect(metadata).toMatchObject({ width: 480, height: 640 });
		expect(metadata.orientation).toBeUndefined();
		expect(metadata.exif).toBeUndefined();
	});

	it("returns null for HEIC, truncated, and non-photo input", async () => {
		const heic = new Uint8Array(64);
		heic.set(new TextEncoder().encode("ftypheic"), 4);
		const svg = new TextEncoder().encode(
			'<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
		);

		expect(await generateThumbnail(heic)).toBeNull();
		expect(
			await generateThumbnail(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])),
		).toBeNull();
		expect(await generateThumbnail(svg)).toBeNull();
	});

	it("rejects images above the pixel limit", async () => {
		const bomb = await image(10_000, 5_001).png().toBuffer();

		expect(await generateThumbnail(bomb)).toBeNull();
		expect(console.error).toHaveBeenCalledWith(
			expect.stringContaining("pixel limit"),
		);
	});
});

describe("createPhotoThumbnail", () => {
	const photo = {
		id: "photo-1",
		s3Key: "users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
	};

	beforeEach(async () => {
		vi.resetAllMocks();
		mocks.getBytes.mockResolvedValue(await image(60, 80).jpeg().toBuffer());
	});

	it("keeps the object when the database update fails", async () => {
		mocks.setPhotoThumbKey.mockRejectedValue(new Error("connection lost"));

		await expect(createPhotoThumbnail("user-a", photo)).rejects.toThrow(
			"connection lost",
		);
		expect(mocks.put).toHaveBeenCalledTimes(1);
		expect(mocks.delete).not.toHaveBeenCalled();
	});

	it("refuses a photo key of another user before any S3 call", async () => {
		await expect(createPhotoThumbnail("user-b", photo)).rejects.toThrow(
			"Not found",
		);
		expect(mocks.getBytes).not.toHaveBeenCalled();
	});
});

describe("createLimiter", () => {
	it("never runs more tasks than allowed and survives failures", async () => {
		const limit = createLimiter(2);
		let active = 0;
		let peak = 0;
		const results = await Promise.allSettled(
			Array.from({ length: 7 }, (_, index) =>
				limit(async () => {
					active += 1;
					peak = Math.max(peak, active);
					await new Promise((resolve) => setTimeout(resolve, 5));
					active -= 1;
					if (index === 1) throw new Error("boom");
					return index;
				}),
			),
		);

		expect(peak).toBe(2);
		expect(
			results.filter((result) => result.status === "fulfilled"),
		).toHaveLength(6);
	});

	it("drops a queued task when its signal aborts", async () => {
		const limit = createLimiter(1);
		let release = () => {};
		const first = limit(
			() =>
				new Promise<void>((resolve) => {
					release = resolve;
				}),
		);
		const controller = new AbortController();
		const task = vi.fn();
		const queued = limit(task, controller.signal);
		controller.abort(new Error("too slow"));

		await expect(queued).rejects.toThrow("too slow");
		release();
		await first;
		expect(task).not.toHaveBeenCalled();
		// The slot is free again.
		expect(await limit(async () => "ok")).toBe("ok");
	});
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UploadOptions } from "#/lib/upload";

const mocks = vi.hoisted(() => ({
	request: vi.fn(),
	confirm: vi.fn(),
	put: vi.fn(),
	compress: vi.fn(),
}));

vi.mock("#/lib/image", () => ({ compressImage: mocks.compress }));
vi.mock("#/lib/upload", async (importOriginal) => ({
	...(await importOriginal<typeof import("#/lib/upload")>()),
	uploadFileToS3: mocks.put,
}));
vi.mock("./server/photos", () => ({
	requestPhotoUpload: mocks.request,
	confirmPhotoUpload: mocks.confirm,
}));

const jpeg = new File(["image"], "a.jpg", { type: "image/jpeg" });
const png = new File(["image"], "a.png", { type: "image/png" });
const details = { takenOn: "2026-01-01" };
const saved = { id: "photo-1" };

/** The key sent along with each upload request, in order. */
const sentKeys = () =>
	mocks.request.mock.calls.map(([{ data }]) => data.reuseKey);

/** Creates a promise that the test settles itself. */
function deferred<T>() {
	let resolve: (value: T) => void = () => {};
	let reject: (error: unknown) => void = () => {};
	const promise = new Promise<T>((onResolve, onReject) => {
		resolve = onResolve;
		reject = onReject;
	});
	return { promise, resolve, reject };
}

describe("upload-photo", () => {
	let module: typeof import("./upload-photo");

	beforeEach(async () => {
		vi.resetAllMocks();
		// The remembered keys live in the module, so each test gets a fresh one.
		vi.resetModules();
		module = await import("./upload-photo");

		let issued = 0;
		mocks.request.mockImplementation(async ({ data }) => {
			issued += 1;
			const key = data.reuseKey ?? `key-${issued}`;
			return { key, url: `https://signed.example/${key}` };
		});
		mocks.put.mockResolvedValue(undefined);
		mocks.confirm.mockResolvedValue(saved);
		mocks.compress.mockImplementation(async (file: File) => file);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	describe("preparePhoto", () => {
		it("returns the compressed file", async () => {
			const small = new File(["x"], "a.jpg", { type: "image/jpeg" });
			mocks.compress.mockResolvedValue(small);
			expect(await module.preparePhoto(jpeg)).toBe(small);
		});

		it("rejects other types and large files with a known message", async () => {
			const gif = new File(["x"], "a.gif", { type: "image/gif" });
			await expect(module.preparePhoto(gif)).rejects.toMatchObject({
				name: "AppError",
				code: "INVALID",
				message: "Unsupported image type",
			});

			const large = new File(["x"], "a.jpg", { type: "image/jpeg" });
			Object.defineProperty(large, "size", { value: 10 * 1024 * 1024 + 1 });
			await expect(module.preparePhoto(large)).rejects.toMatchObject({
				name: "AppError",
				code: "INVALID",
				message: "Photo must be 10 MB or smaller",
			});
			expect(mocks.compress).not.toHaveBeenCalled();
		});
	});

	describe("storePhoto", () => {
		it("requests, uploads, and confirms, reporting phases and progress", async () => {
			const steps: string[] = [];
			mocks.put.mockImplementation(
				async (_url: string, _file: File, options: UploadOptions) => {
					steps.push("put");
					options.onProgress?.(50);
				},
			);
			mocks.confirm.mockImplementation(async () => {
				steps.push("confirm");
				return saved;
			});

			const photo = await module.storePhoto(
				jpeg,
				{ ...details, createdAt: "2026-01-01T08:00:00.000Z" },
				{
					onPhase: (phase) => steps.push(phase),
					onProgress: (percent) => steps.push(`${percent}%`),
				},
			);

			expect(photo).toBe(saved);
			expect(steps).toEqual(["uploading", "put", "50%", "saving", "confirm"]);
			expect(mocks.put).toHaveBeenCalledWith(
				"https://signed.example/key-1",
				jpeg,
				expect.anything(),
			);
			expect(mocks.confirm).toHaveBeenCalledWith({
				data: {
					key: "key-1",
					takenOn: "2026-01-01",
					createdAt: "2026-01-01T08:00:00.000Z",
					contentType: "image/jpeg",
					sizeBytes: jpeg.size,
					weightEntryId: null,
					angle: null,
					note: null,
				},
			});
		});

		it("reuses the key of failed uploads until one works", async () => {
			mocks.put.mockRejectedValue(new Error("offline"));
			for (let attempt = 0; attempt < 10; attempt += 1) {
				await expect(module.storePhoto(jpeg, details)).rejects.toThrow(
					"offline",
				);
			}
			mocks.put.mockResolvedValue(undefined);
			await module.storePhoto(jpeg, details);
			await module.storePhoto(jpeg, details);

			expect(sentKeys()).toEqual([
				undefined,
				...Array.from({ length: 10 }, () => "key-1"),
				// Confirmed, so the key is used up.
				undefined,
			]);
		});

		it("reuses the key of a cancelled upload", async () => {
			const controller = new AbortController();
			mocks.put.mockImplementation(async () => {
				controller.abort();
				throw new DOMException("Upload cancelled", "AbortError");
			});
			await expect(
				module.storePhoto(jpeg, details, { signal: controller.signal }),
			).rejects.toMatchObject({ name: "AbortError" });

			mocks.put.mockResolvedValue(undefined);
			await module.storePhoto(jpeg, details);
			expect(sentKeys()).toEqual([undefined, "key-1"]);
		});

		it("never reuses a key for another image type", async () => {
			mocks.put.mockRejectedValueOnce(new Error("offline"));
			await expect(module.storePhoto(jpeg, details)).rejects.toThrow();

			await module.storePhoto(png, details);
			await module.storePhoto(jpeg, details);
			expect(sentKeys()).toEqual([undefined, undefined, "key-1"]);
		});

		it("gives parallel uploads different keys", async () => {
			mocks.put.mockRejectedValueOnce(new Error("offline"));
			await expect(module.storePhoto(jpeg, details)).rejects.toThrow();

			await Promise.all([
				module.storePhoto(jpeg, details),
				module.storePhoto(jpeg, details),
			]);
			expect(sentKeys()).toEqual([undefined, "key-1", undefined]);
		});

		it("never reuses a key once confirming has started", async () => {
			mocks.confirm.mockRejectedValueOnce(new Error("lost answer"));
			await expect(module.storePhoto(jpeg, details)).rejects.toThrow(
				"lost answer",
			);

			await module.storePhoto(jpeg, details);
			expect(sentKeys()).toEqual([undefined, undefined]);
		});

		it("keeps the sent key when the request itself fails", async () => {
			mocks.put.mockRejectedValueOnce(new Error("offline"));
			await expect(module.storePhoto(jpeg, details)).rejects.toThrow();
			mocks.request.mockRejectedValueOnce(new TypeError("Failed to fetch"));
			await expect(module.storePhoto(jpeg, details)).rejects.toThrow();

			await module.storePhoto(jpeg, details);
			expect(sentKeys()).toEqual([undefined, "key-1", "key-1"]);
		});

		it("drops a key the server did not accept", async () => {
			mocks.put.mockRejectedValueOnce(new Error("offline"));
			await expect(module.storePhoto(jpeg, details)).rejects.toThrow();
			mocks.request.mockResolvedValueOnce({ key: "other", url: "u" });
			mocks.put.mockRejectedValueOnce(new Error("offline"));
			await expect(module.storePhoto(jpeg, details)).rejects.toThrow();

			await module.storePhoto(jpeg, details);
			await module.storePhoto(jpeg, details);
			expect(sentKeys()).toEqual([undefined, "key-1", "other", undefined]);
		});

		it("gives up a request after 30 seconds and keeps its late key", async () => {
			vi.useFakeTimers();
			const answer = deferred<{ key: string; url: string }>();
			mocks.request.mockReturnValueOnce(answer.promise);
			let error: unknown;
			const failed = module.storePhoto(jpeg, details).catch((reason) => {
				error = reason;
			});

			await vi.advanceTimersByTimeAsync(29_000);
			expect(error).toBeUndefined();
			await vi.advanceTimersByTimeAsync(1000);
			await failed;
			expect(error).toMatchObject({ name: "UploadError", reason: "timeout" });
			expect(mocks.put).not.toHaveBeenCalled();

			answer.resolve({ key: "late", url: "u" });
			await vi.advanceTimersByTimeAsync(0);
			await module.storePhoto(jpeg, details);
			expect(sentKeys()).toEqual([undefined, "late"]);
		});

		it("stops waiting for a request when cancelled and keeps its late key", async () => {
			const controller = new AbortController();
			const answer = deferred<{ key: string; url: string }>();
			mocks.request.mockReturnValueOnce(answer.promise);
			const failed = module.storePhoto(jpeg, details, {
				signal: controller.signal,
			});
			controller.abort();
			await expect(failed).rejects.toMatchObject({ name: "AbortError" });

			answer.resolve({ key: "late", url: "u" });
			await answer.promise;
			await module.storePhoto(jpeg, details);
			expect(sentKeys()).toEqual([undefined, "late"]);
		});

		it("requests nothing when it was cancelled before", async () => {
			const controller = new AbortController();
			controller.abort();
			await expect(
				module.storePhoto(jpeg, details, { signal: controller.signal }),
			).rejects.toMatchObject({ name: "AbortError" });
			expect(mocks.request).not.toHaveBeenCalled();
		});

		it("does not confirm when cancelled right after the last byte", async () => {
			const controller = new AbortController();
			mocks.put.mockImplementationOnce(async () => controller.abort());
			await expect(
				module.storePhoto(jpeg, details, { signal: controller.signal }),
			).rejects.toMatchObject({ name: "AbortError" });
			expect(mocks.confirm).not.toHaveBeenCalled();

			await module.storePhoto(jpeg, details);
			expect(sentKeys()).toEqual([undefined, "key-1"]);
		});

		it("gives up confirming after 30 seconds and does not reuse the key", async () => {
			vi.useFakeTimers();
			mocks.confirm.mockReturnValueOnce(new Promise(() => {}));
			let error: unknown;
			module.storePhoto(jpeg, details).catch((reason) => {
				error = reason;
			});
			await vi.advanceTimersByTimeAsync(29_000);
			expect(error).toBeUndefined();
			await vi.advanceTimersByTimeAsync(1000);
			expect(error).toMatchObject({ name: "UploadError", reason: "timeout" });

			await module.storePhoto(jpeg, details);
			expect(sentKeys()).toEqual([undefined, undefined]);
			expect(vi.getTimerCount()).toBe(0);
		});

		it("reports the saved photo even when cancelled while saving", async () => {
			const controller = new AbortController();
			mocks.confirm.mockImplementation(async () => {
				controller.abort();
				return saved;
			});
			expect(
				await module.storePhoto(jpeg, details, { signal: controller.signal }),
			).toBe(saved);
		});
	});
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "#/lib/errors";
import { UploadError } from "#/lib/upload";
import type { Backup } from "./backup-schema";
import { restorePhotos } from "./restore-photos";

const mocks = vi.hoisted(() => ({
	storePhoto: vi.fn(),
	readBackupPhoto: vi.fn(),
}));

vi.mock("#/features/photos/upload-photo", () => ({
	storePhoto: mocks.storePhoto,
}));
vi.mock("./read-backup", () => ({ readBackupPhoto: mocks.readBackupPhoto }));

const photo = (id: string) => ({
	id,
	file: `photos/${id}.jpg`,
	takenOn: "2026-01-01",
	weightEntryId: "old-entry",
	angle: "FRONT" as const,
	note: "note",
	contentType: "image/jpeg" as const,
	sizeBytes: 3,
	createdAt: "2026-01-01T08:00:00.000Z",
});
const backup: Backup = {
	version: 1,
	settings: null,
	goals: [],
	weights: [],
	measurements: [],
	photos: [photo("a"), photo("b"), photo("c")],
};
const missing = ["a", "b", "c"].map((id) => ({
	id,
	weightEntryId: "new-entry",
}));
const image = new File(["img"], "x", { type: "image/jpeg" });
const archive = new Blob(["zip"]);

describe("restorePhotos", () => {
	beforeEach(() => {
		vi.resetAllMocks();
		mocks.readBackupPhoto.mockResolvedValue(image);
	});

	it("uploads only missing photos with their details and the new entry", async () => {
		const progress = vi.fn();
		const result = await restorePhotos(
			archive,
			backup,
			missing.slice(1),
			progress,
		);
		expect(result).toEqual({ added: 2, failed: 0, error: null });
		expect(mocks.storePhoto).toHaveBeenCalledTimes(2);
		expect(mocks.storePhoto).toHaveBeenCalledWith(image, {
			takenOn: "2026-01-01",
			weightEntryId: "new-entry",
			angle: "FRONT",
			note: "note",
			createdAt: "2026-01-01T08:00:00.000Z",
		});
		expect(progress.mock.calls).toEqual([[0], [1]]);
	});

	it("skips damaged and rejected photos", async () => {
		mocks.readBackupPhoto.mockResolvedValueOnce(null);
		mocks.storePhoto.mockRejectedValueOnce(
			new AppError("Invalid upload", "INVALID"),
		);
		expect(await restorePhotos(archive, backup, missing, vi.fn())).toEqual({
			added: 1,
			failed: 2,
			error: null,
		});
	});

	it.each([
		new AppError("Storage limit reached", "CONFLICT"),
		new AppError("Too many uploads. Try again later.", "TOO_MANY_REQUESTS"),
		new AppError("Not found", "NOT_FOUND"),
		new UploadError("network", "Upload failed"),
		new UploadError("timeout", "Upload timed out"),
		new UploadError("rejected", "Upload failed (403)"),
	])("stops when the next photo would fail too: %s", async (error) => {
		mocks.storePhoto.mockResolvedValueOnce({}).mockRejectedValueOnce(error);
		expect(await restorePhotos(archive, backup, missing, vi.fn())).toEqual({
			added: 1,
			failed: 0,
			error,
		});
		expect(mocks.storePhoto).toHaveBeenCalledTimes(2);
	});

	it("does not call photos damaged when the archive became unreadable", async () => {
		const error = new DOMException("gone", "NotReadableError");
		mocks.readBackupPhoto.mockRejectedValue(error);
		expect(await restorePhotos(archive, backup, missing, vi.fn())).toEqual({
			added: 0,
			failed: 0,
			error,
		});
	});
});

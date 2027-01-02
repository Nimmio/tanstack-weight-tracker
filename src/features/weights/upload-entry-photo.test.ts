import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "#/lib/errors";
import { UploadError } from "#/lib/upload";
import { uploadEntryPhoto } from "./upload-entry-photo";

type ErrorOptions = {
	id: number;
	duration: number;
	closeButton: boolean;
	classNames: { closeButton: string };
	action: { label: string; onClick: () => void };
};

const mocks = vi.hoisted(() => ({
	prepare: vi.fn(),
	store: vi.fn(),
	loading: vi.fn(),
	success: vi.fn(),
	error: vi.fn(),
}));

vi.mock("#/features/photos/upload-photo", () => ({
	preparePhoto: mocks.prepare,
	storePhoto: mocks.store,
}));

vi.mock("sonner", () => ({
	toast: {
		loading: mocks.loading,
		success: mocks.success,
		error: mocks.error,
	},
}));

const file = new File(["original"], "progress.jpg", { type: "image/jpeg" });
const prepared = new File(["small"], "progress.jpg", { type: "image/jpeg" });
const input = { file, takenOn: "2026-01-02", weightEntryId: "entry-1" };

const errorOptions = () => mocks.error.mock.calls.at(-1)?.[1] as ErrorOptions;

describe("uploadEntryPhoto", () => {
	beforeEach(() => {
		let toastId = 0;
		mocks.prepare.mockReset().mockResolvedValue(prepared);
		mocks.store.mockReset().mockResolvedValue({});
		mocks.loading.mockReset().mockImplementation(() => ++toastId);
		mocks.success.mockReset();
		mocks.error.mockReset();
	});

	it("shows loading, turns it into success, then reloads the lists", async () => {
		let finish: () => void = () => undefined;
		mocks.store.mockReturnValue(
			new Promise<void>((done) => {
				finish = done;
			}),
		);
		const onUploaded = vi.fn().mockResolvedValue(undefined);
		const done = uploadEntryPhoto(input, onUploaded);

		expect(mocks.loading).toHaveBeenCalledWith("Uploading photo...");
		expect(mocks.success).not.toHaveBeenCalled();
		finish();
		await done;

		expect(mocks.store).toHaveBeenCalledWith(prepared, {
			takenOn: "2026-01-02",
			weightEntryId: "entry-1",
			createdAt: expect.any(String),
		});
		expect(mocks.success).toHaveBeenCalledWith("Photo uploaded", { id: 1 });
		expect(onUploaded).toHaveBeenCalledOnce();
		expect(mocks.error).not.toHaveBeenCalled();
	});

	it("keeps the photo on its day when the entry no longer exists", async () => {
		mocks.store.mockRejectedValueOnce(new AppError("Not found", "NOT_FOUND"));

		await uploadEntryPhoto(input, vi.fn());

		expect(mocks.store).toHaveBeenCalledTimes(2);
		expect(mocks.store.mock.calls[1][1]).toMatchObject({
			takenOn: "2026-01-02",
			weightEntryId: null,
		});
		expect(mocks.success).toHaveBeenCalledOnce();
		expect(mocks.error).not.toHaveBeenCalled();
	});

	it("keeps the failure until it is closed or retried", async () => {
		mocks.store.mockRejectedValue(new Error("boom"));
		const onUploaded = vi.fn();

		await expect(uploadEntryPhoto(input, onUploaded)).resolves.toBeUndefined();

		expect(mocks.error).toHaveBeenCalledWith(
			"Weight saved, but the photo failed",
			expect.objectContaining({
				id: 1,
				duration: Number.POSITIVE_INFINITY,
				closeButton: true,
				classNames: { closeButton: expect.any(String) },
				action: expect.objectContaining({ label: "Retry" }),
			}),
		);
		expect(onUploaded).not.toHaveBeenCalled();
	});

	it("retries in a new toast with the same file and createdAt", async () => {
		mocks.store.mockRejectedValueOnce(new Error("boom"));
		const onUploaded = vi.fn().mockResolvedValue(undefined);
		await uploadEntryPhoto(input, onUploaded);

		errorOptions().action.onClick();
		await vi.waitFor(() => expect(onUploaded).toHaveBeenCalledOnce());

		expect(mocks.prepare).toHaveBeenCalledOnce();
		expect(mocks.store).toHaveBeenCalledTimes(2);
		expect(mocks.store.mock.calls[1]).toEqual(mocks.store.mock.calls[0]);
		// Sonner removes the old toast after the action, so it needs a new one.
		expect(mocks.success).toHaveBeenCalledWith("Photo uploaded", { id: 2 });
	});

	it("prepares again when preparing failed", async () => {
		mocks.prepare.mockRejectedValueOnce(new Error("boom"));
		await uploadEntryPhoto(input, vi.fn());

		errorOptions().action.onClick();
		await vi.waitFor(() => expect(mocks.success).toHaveBeenCalled());

		expect(mocks.prepare).toHaveBeenCalledTimes(2);
	});

	it("does not report a failed list reload as a failed upload", async () => {
		const onUploaded = vi.fn().mockRejectedValue(new Error("offline"));

		await expect(uploadEntryPhoto(input, onUploaded)).resolves.toBeUndefined();

		expect(mocks.success).toHaveBeenCalled();
		expect(mocks.error).not.toHaveBeenCalled();
	});

	it("names the connection after a timeout", async () => {
		mocks.store.mockRejectedValue(new UploadError("timeout", "Timed out"));

		await uploadEntryPhoto(input, vi.fn());

		expect(mocks.error.mock.calls[0][0]).toMatch(
			/^Weight saved, but the photo failed: .*connection/i,
		);
	});
});

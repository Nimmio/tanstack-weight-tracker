import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "#/lib/errors";
import {
	photoQueryOptions,
	photosKeys,
	photosPageQueryOptions,
} from "./queries";

const SIGNED_PHOTO_URL_TTL_MS = 5 * 60 * 1000;

const mocks = vi.hoisted(() => ({ listPhotosPage: vi.fn() }));

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => ({ data: { user: { id: "user-a" } }, isPending: false }),
	},
}));

vi.mock("./server/photos", () => ({
	getPhoto: vi.fn(),
	listPhotoPickerOptions: vi.fn(),
	listPhotosPage: mocks.listPhotosPage,
	removePhoto: vi.fn(),
	updatePhotoDate: vi.fn(),
}));

describe("photo query options", () => {
	beforeEach(() => {
		mocks.listPhotosPage.mockReset();
	});

	it("become stale well before the 5 minute signed photo URLs expire", () => {
		for (const options of [
			photosPageQueryOptions("user-a"),
			photoQueryOptions("user-a", "photo-1"),
		]) {
			expect(options.staleTime).toBe(2 * 60 * 1000);
			expect(options.staleTime as number).toBeLessThan(SIGNED_PHOTO_URL_TTL_MS);
		}
	});

	it("do not refetch every loaded page on focus or reconnect", () => {
		const options = photosPageQueryOptions("user-a");

		expect(options.refetchOnWindowFocus).toBe(false);
		expect(options.refetchOnReconnect).toBe(false);
	});

	it("load only the first page and pass the angle to the server", async () => {
		mocks.listPhotosPage.mockResolvedValue({ items: [], nextCursor: "c1" });
		const queryClient = new QueryClient();

		await queryClient.ensureInfiniteQueryData(
			photosPageQueryOptions("user-a", { angle: "NONE" }),
		);

		expect(mocks.listPhotosPage).toHaveBeenCalledOnce();
		expect(mocks.listPhotosPage).toHaveBeenCalledWith({
			data: { cursor: undefined, angle: "NONE" },
		});
	});

	it("do not retry a deleted photo", () => {
		const retry = photoQueryOptions("user-a", "photo-1").retry as (
			count: number,
			error: Error,
		) => boolean;

		expect(retry(0, new AppError("Not found", "NOT_FOUND"))).toBe(false);
		expect(retry(0, new Error("offline"))).toBe(true);
		expect(retry(3, new Error("offline"))).toBe(false);
	});

	it("share the user prefix so one invalidation reaches every query", () => {
		const prefix = photosKeys.list("user-a");

		for (const key of [
			photosKeys.page("user-a"),
			photosKeys.page("user-a", { angle: "FRONT" }),
			photosKeys.picker("user-a"),
			photosKeys.single("user-a", "photo-1"),
		]) {
			expect(key.slice(0, prefix.length)).toEqual(prefix);
		}
	});
});

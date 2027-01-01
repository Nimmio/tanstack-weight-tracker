import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { photosKeys } from "#/features/photos/queries";
import { photoIdsForEntry, usePhotosByEntry } from "./usePhotosByEntry";

const mocks = vi.hoisted(() => ({
	listPhotoPickerOptions: vi.fn(),
}));

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => ({
			data: { user: { id: "user-a" } },
			isPending: false,
		}),
	},
}));

vi.mock("#/features/photos/server/photos", () => ({
	listPhotoPickerOptions: mocks.listPhotoPickerOptions,
}));

const linked = {
	id: "photo-1",
	takenOn: "2026-01-01",
	angle: null,
	weightEntryId: "entry-1",
};

function setup() {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	const { result } = renderHook(() => usePhotosByEntry(), {
		wrapper: ({ children }: { children: ReactNode }) => (
			<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
		),
	});
	return { queryClient, result };
}

describe("usePhotosByEntry", () => {
	beforeEach(() => {
		mocks.listPhotoPickerOptions.mockReset();
	});

	it("collects linked photo ids and skips unlinked photos", () => {
		const options = [
			{ id: "photo-1", weightEntryId: "entry-1" },
			{ id: "photo-2", weightEntryId: null },
			{ id: "photo-3", weightEntryId: "entry-1" },
		];

		expect(photoIdsForEntry(options, "entry-1")).toEqual([
			"photo-1",
			"photo-3",
		]);
		expect(photoIdsForEntry(options, "entry-2")).toEqual([]);
	});

	it("answers from the shared picker cache", async () => {
		mocks.listPhotoPickerOptions.mockResolvedValue([linked]);
		const { queryClient, result } = setup();
		await waitFor(() =>
			expect(queryClient.getQueryData(photosKeys.picker("user-a"))).toEqual([
				linked,
			]),
		);

		await expect(result.current("entry-1")).resolves.toEqual(["photo-1"]);
		await expect(result.current("entry-2")).resolves.toEqual([]);
		expect(mocks.listPhotoPickerOptions).toHaveBeenCalledOnce();
	});

	it("waits for a running request instead of reporting no photos", async () => {
		let resolve: (options: unknown[]) => void = () => {};
		mocks.listPhotoPickerOptions.mockReturnValue(
			new Promise((done) => {
				resolve = done;
			}),
		);
		const { result } = setup();
		const lookup = result.current("entry-1");
		await act(async () => resolve([linked]));

		await expect(lookup).resolves.toEqual(["photo-1"]);
		expect(mocks.listPhotoPickerOptions).toHaveBeenCalledOnce();
	});

	it("asks again after a failure and rejects while links are unknown", async () => {
		mocks.listPhotoPickerOptions.mockRejectedValue(new Error("offline"));
		const { queryClient, result } = setup();
		await waitFor(() =>
			expect(
				queryClient.getQueryState(photosKeys.picker("user-a"))?.status,
			).toBe("error"),
		);

		await expect(result.current("entry-1")).rejects.toThrow("offline");

		mocks.listPhotoPickerOptions.mockResolvedValue([linked]);
		await expect(result.current("entry-1")).resolves.toEqual(["photo-1"]);
	});

	it("reloads invalidated options before answering", async () => {
		mocks.listPhotoPickerOptions.mockResolvedValue([]);
		const { queryClient, result } = setup();
		await waitFor(() =>
			expect(queryClient.getQueryData(photosKeys.picker("user-a"))).toEqual([]),
		);

		mocks.listPhotoPickerOptions.mockResolvedValue([linked]);
		void queryClient.invalidateQueries({ queryKey: photosKeys.list("user-a") });
		await expect(result.current("entry-1")).resolves.toEqual(["photo-1"]);
	});
});

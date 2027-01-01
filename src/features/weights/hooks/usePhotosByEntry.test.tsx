import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	groupPhotoIdsByEntry,
	photosByEntryKey,
	usePhotosByEntry,
} from "./usePhotosByEntry";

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

function wrapper(queryClient: QueryClient) {
	return function Wrapper({ children }: { children: ReactNode }) {
		return (
			<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
		);
	};
}

describe("usePhotosByEntry", () => {
	beforeEach(() => {
		mocks.listPhotoPickerOptions.mockReset();
	});

	it("uses the shared picker query key", () => {
		expect(photosByEntryKey("user-a")).toEqual(["photos", "user-a", "picker"]);
	});

	it("groups photo ids by linked weight entry and skips unlinked photos", () => {
		const grouped = groupPhotoIdsByEntry([
			{ id: "photo-1", weightEntryId: "entry-1" },
			{ id: "photo-2", weightEntryId: null },
			{ id: "photo-3", weightEntryId: "entry-1" },
		]);

		expect(grouped.get("entry-1")).toEqual(["photo-1", "photo-3"]);
		expect(grouped.has("entry-2")).toBe(false);
	});

	it("loads picker options into a map keyed by weight entry", async () => {
		mocks.listPhotoPickerOptions.mockResolvedValue([
			{
				id: "photo-1",
				takenOn: "2026-01-01",
				angle: null,
				weightEntryId: "entry-1",
			},
		]);
		const queryClient = new QueryClient({
			defaultOptions: { queries: { retry: false } },
		});
		const { result } = renderHook(() => usePhotosByEntry(), {
			wrapper: wrapper(queryClient),
		});

		await waitFor(() =>
			expect(result.current.get("entry-1")).toEqual(["photo-1"]),
		);
		expect(queryClient.getQueryData(photosByEntryKey("user-a"))).toHaveLength(
			1,
		);
		expect(mocks.listPhotoPickerOptions).toHaveBeenCalledOnce();
	});
});

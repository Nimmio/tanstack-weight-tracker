import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
	useCreateWeight,
	useImportWeights,
	useWeightMonths,
	useWeights,
	useWeightsPage,
	weightsKeys,
} from "./queries";

const mocks = vi.hoisted(() => ({
	listWeights: vi.fn(),
	listWeightsPage: vi.fn(),
	listWeightMonths: vi.fn(),
	createWeight: vi.fn(),
	importWeights: vi.fn(),
}));

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => ({
			data: { user: { id: "user-a" } },
			isPending: false,
		}),
	},
}));

vi.mock("./server/weights", () => ({
	listWeights: mocks.listWeights,
	listWeightsPage: mocks.listWeightsPage,
	listWeightMonths: mocks.listWeightMonths,
	createWeight: mocks.createWeight,
	importWeights: mocks.importWeights,
	updateWeight: vi.fn(),
	removeWeight: vi.fn(),
}));

const entry = {
	id: "entry-1",
	date: "2026-01-01",
	weightKg: 70,
	note: null,
	createdAt: "2026-01-01T00:00:00.000Z",
	updatedAt: "2026-01-01T00:00:00.000Z",
};

/**
 * Wraps hook tests in a query client provider.
 *
 * @param queryClient - Query client used by the hook.
 * @returns A provider component.
 */
function wrapper(queryClient: QueryClient) {
	return function Wrapper({ children }: { children: ReactNode }) {
		return (
			<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
		);
	};
}

describe("weights queries", () => {
	it("includes the user ID in query keys", () => {
		expect(weightsKeys.list("user-a")).toEqual(["weights", "user-a"]);
		expect(weightsKeys.months("user-a")).toEqual([
			"weights",
			"user-a",
			"months",
		]);
		expect(
			weightsKeys.page("user-a", { month: "2026-01", order: "asc" }),
		).toEqual([
			"weights",
			"user-a",
			"page",
			{ month: "2026-01", order: "asc" },
		]);
		expect(weightsKeys.page("user-a", { order: "desc" })).toEqual([
			"weights",
			"user-a",
			"page",
			{ month: null, order: "desc" },
		]);
	});

	it("loads the signed-in user's entries", async () => {
		mocks.listWeights.mockResolvedValue([entry]);
		const queryClient = new QueryClient({
			defaultOptions: { queries: { retry: false } },
		});
		const { result } = renderHook(() => useWeights(), {
			wrapper: wrapper(queryClient),
		});

		await waitFor(() => expect(result.current.data).toEqual([entry]));
	});

	it("paginates history pages with the next cursor", async () => {
		const pageOne = {
			items: [{ ...entry, previousWeightKg: null }],
			nextCursor: "cursor-1",
		};
		const pageTwo = {
			items: [{ ...entry, id: "entry-2", previousWeightKg: 70 }],
			nextCursor: null,
		};
		mocks.listWeightsPage
			.mockResolvedValueOnce(pageOne)
			.mockResolvedValueOnce(pageTwo);
		const queryClient = new QueryClient({
			defaultOptions: { queries: { retry: false } },
		});
		const { result } = renderHook(
			() => useWeightsPage({ month: "2026-01", order: "desc" }),
			{ wrapper: wrapper(queryClient) },
		);

		await waitFor(() => expect(result.current.data?.pages).toHaveLength(1));
		expect(mocks.listWeightsPage).toHaveBeenCalledWith({
			data: { cursor: undefined, month: "2026-01", order: "desc" },
		});
		expect(result.current.hasNextPage).toBe(true);

		await act(async () => {
			await result.current.fetchNextPage();
		});

		await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
		expect(mocks.listWeightsPage).toHaveBeenLastCalledWith({
			data: { cursor: "cursor-1", month: "2026-01", order: "desc" },
		});
		expect(result.current.hasNextPage).toBe(false);
		expect(
			result.current.data?.pages.flatMap((page) => page.items),
		).toHaveLength(2);
	});

	it("loads the user's months", async () => {
		mocks.listWeightMonths.mockResolvedValue(["2026-02", "2026-01"]);
		const queryClient = new QueryClient({
			defaultOptions: { queries: { retry: false } },
		});
		const { result } = renderHook(() => useWeightMonths(), {
			wrapper: wrapper(queryClient),
		});

		await waitFor(() =>
			expect(result.current.data).toEqual(["2026-02", "2026-01"]),
		);
	});

	it("invalidates the user's list after creating an entry", async () => {
		mocks.createWeight.mockResolvedValue(entry);
		const queryClient = new QueryClient();
		const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
		const { result } = renderHook(() => useCreateWeight(), {
			wrapper: wrapper(queryClient),
		});

		await result.current.mutateAsync({
			date: "2026-01-01",
			weightKg: 70,
		});

		expect(mocks.createWeight).toHaveBeenCalledWith({
			data: { date: "2026-01-01", weightKg: 70 },
		});
		expect(invalidateSpy).toHaveBeenCalledWith({
			queryKey: weightsKeys.list("user-a"),
			exact: false,
		});
	});

	it("invalidates the user's list after importing entries", async () => {
		mocks.importWeights.mockResolvedValue({
			created: 2,
			skipped: 0,
			updated: 0,
		});
		const queryClient = new QueryClient();
		const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
		const { result } = renderHook(() => useImportWeights(), {
			wrapper: wrapper(queryClient),
		});
		const entries = [{ date: "2026-01-01", weightKg: 70 }];

		await result.current.mutateAsync({ entries });

		expect(mocks.importWeights).toHaveBeenCalledWith({ data: { entries } });
		expect(invalidateSpy).toHaveBeenCalledWith({
			queryKey: weightsKeys.list("user-a"),
			exact: false,
		});
	});

	it("invalidates page and month caches through the prefix key", async () => {
		mocks.createWeight.mockResolvedValue(entry);
		const queryClient = new QueryClient();
		queryClient.setQueryData(weightsKeys.months("user-a"), ["2026-01"]);
		queryClient.setQueryData(
			weightsKeys.page("user-a", { month: "2026-01", order: "desc" }),
			{ pages: [{ items: [], nextCursor: null }], pageParams: [null] },
		);
		const { result } = renderHook(() => useCreateWeight(), {
			wrapper: wrapper(queryClient),
		});

		await result.current.mutateAsync({ date: "2026-01-01", weightKg: 70 });

		expect(
			queryClient.getQueryState(weightsKeys.months("user-a"))?.isInvalidated,
		).toBe(true);
		expect(
			queryClient.getQueryState(
				weightsKeys.page("user-a", { month: "2026-01", order: "desc" }),
			)?.isInvalidated,
		).toBe(true);
	});
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
	useCreateWeight,
	useImportWeights,
	useWeights,
	weightsKeys,
} from "./queries";

const mocks = vi.hoisted(() => ({
	listWeights: vi.fn(),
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
		});
	});
});

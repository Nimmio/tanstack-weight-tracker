import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { useWeightUnit } from "./queries";

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => ({
			data: { user: { id: "user-a" } },
			isPending: false,
		}),
	},
}));

vi.mock("./server/settings", () => ({
	getSettings: vi.fn().mockResolvedValue({
		id: "settings-a",
		userId: "user-a",
		weightUnit: "LB",
	}),
	updateSettings: vi.fn(),
}));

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

describe("useWeightUnit", () => {
	it("defaults to KG and then returns the saved unit", async () => {
		const queryClient = new QueryClient({
			defaultOptions: { queries: { retry: false } },
		});
		const { result } = renderHook(() => useWeightUnit(), {
			wrapper: wrapper(queryClient),
		});

		expect(result.current).toBe("KG");
		await waitFor(() => expect(result.current).toBe("LB"));
	});
});

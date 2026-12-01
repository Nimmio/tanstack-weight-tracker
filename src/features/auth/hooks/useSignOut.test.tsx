import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { useSignOut } from "./useSignOut";

const mocks = vi.hoisted(() => ({
	signOut: vi.fn(),
	navigate: vi.fn(),
	invalidate: vi.fn(),
}));

vi.mock("#/lib/auth-client", () => ({
	authClient: { signOut: mocks.signOut },
}));

vi.mock("@tanstack/react-router", () => ({
	useRouter: () => ({
		navigate: mocks.navigate,
		invalidate: mocks.invalidate,
	}),
}));

/**
 * Wraps a hook test in a query client provider.
 *
 * @param queryClient - The client to expose to the hook.
 * @returns A provider component.
 */
function createWrapper(queryClient: QueryClient) {
	return function Wrapper({ children }: { children: ReactNode }) {
		return (
			<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
		);
	};
}

describe("useSignOut", () => {
	it("signs out, clears cached data, and navigates to login", async () => {
		const queryClient = new QueryClient();
		const clearSpy = vi.spyOn(queryClient, "clear");
		const { result } = renderHook(() => useSignOut(), {
			wrapper: createWrapper(queryClient),
		});

		await result.current();

		expect(mocks.signOut).toHaveBeenCalled();
		expect(clearSpy).toHaveBeenCalled();
		expect(mocks.invalidate).toHaveBeenCalled();
		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/login" });
	});
});

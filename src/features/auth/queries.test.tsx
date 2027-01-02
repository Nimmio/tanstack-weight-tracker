import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRevokeSession } from "./queries";

const mocks = vi.hoisted(() => ({ revokeSession: vi.fn() }));

vi.mock("#/lib/auth-client", () => ({
	authClient: { useSession: () => ({ data: null }) },
}));

vi.mock("./server/account", () => ({
	listSessions: vi.fn(),
	revokeOtherSessions: vi.fn(),
	revokeSession: mocks.revokeSession,
}));

/** Revokes a session and reports whether the session list was reloaded. */
async function revoke(current: boolean) {
	mocks.revokeSession.mockResolvedValue({ revoked: true, current });
	const client = new QueryClient();
	const invalidate = vi.spyOn(client, "invalidateQueries");
	const { result } = renderHook(() => useRevokeSession(), {
		wrapper: ({ children }: { children: ReactNode }) => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		),
	});
	await act(() => result.current.mutateAsync("session-1"));
	return invalidate;
}

describe("useRevokeSession", () => {
	beforeEach(() => mocks.revokeSession.mockReset());

	it("does not reload after ending the own session", async () => {
		expect(await revoke(true)).not.toHaveBeenCalled();
	});

	it("reloads the list after ending another session", async () => {
		expect(await revoke(false)).toHaveBeenCalledWith({
			queryKey: ["sessions"],
		});
	});
});

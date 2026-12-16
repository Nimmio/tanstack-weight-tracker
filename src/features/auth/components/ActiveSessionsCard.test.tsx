import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActiveSessionsCard } from "./ActiveSessionsCard";

const mocks = vi.hoisted(() => ({
	sessions: {
		isLoading: false,
		isError: false,
		refetch: vi.fn(),
		data: [
			{
				id: "session-current",
				device: "Chrome · Linux",
				ipAddress: "127.0.0.1",
				createdAt: "2026-01-05T09:00:00.000Z",
				updatedAt: "2026-01-05T10:00:00.000Z",
				expiresAt: "2026-02-05T09:00:00.000Z",
				current: true,
			},
			{
				id: "session-other",
				device: null,
				ipAddress: null,
				createdAt: "2026-01-04T09:00:00.000Z",
				updatedAt: "2026-01-04T10:00:00.000Z",
				expiresAt: "2026-02-04T09:00:00.000Z",
				current: false,
			},
		],
	},
	revoke: vi.fn(),
	revokeOthers: vi.fn(),
	toastSuccess: vi.fn(),
	toastError: vi.fn(),
	navigate: vi.fn(),
	invalidate: vi.fn(),
	clear: vi.fn(),
}));

vi.mock("../queries", () => ({
	useSessions: () => mocks.sessions,
	useRevokeSession: () => ({
		mutateAsync: mocks.revoke,
		isPending: false,
	}),
	useRevokeOtherSessions: () => ({
		mutateAsync: mocks.revokeOthers,
		isPending: false,
	}),
}));

vi.mock("@tanstack/react-router", () => ({
	useRouter: () => ({
		invalidate: mocks.invalidate,
		navigate: mocks.navigate,
	}),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@tanstack/react-query")>();
	return {
		...actual,
		useQueryClient: () => ({ clear: mocks.clear }),
	};
});

vi.mock("sonner", () => ({
	toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

describe("ActiveSessionsCard", () => {
	beforeEach(() => {
		mocks.revoke.mockReset();
		mocks.revoke.mockResolvedValue({ revoked: true, current: false });
		mocks.revokeOthers.mockReset();
		mocks.revokeOthers.mockResolvedValue({ revoked: 1 });
		mocks.toastSuccess.mockReset();
		mocks.toastError.mockReset();
		mocks.navigate.mockReset();
		mocks.invalidate.mockReset();
		mocks.clear.mockReset();
	});

	it("shows devices, current badge, and last-used dates", () => {
		render(<ActiveSessionsCard />);

		expect(screen.getByText("Chrome · Linux")).toBeInTheDocument();
		expect(screen.getByText("Unknown device")).toBeInTheDocument();
		expect(screen.getByText("Current")).toBeInTheDocument();
		expect(screen.getAllByText(/Last used/)).toHaveLength(2);
	});

	it("signs out one session and all other sessions", async () => {
		render(<ActiveSessionsCard />);

		const signOutButtons = screen.getAllByRole("button", { name: "Sign out" });
		fireEvent.click(signOutButtons[1]);

		await waitFor(() => {
			expect(mocks.revoke).toHaveBeenCalledWith("session-other");
		});
		expect(mocks.toastSuccess).toHaveBeenCalledWith("Session signed out");

		fireEvent.click(
			screen.getByRole("button", { name: "Sign out all other sessions" }),
		);
		await waitFor(() => {
			expect(mocks.revokeOthers).toHaveBeenCalledOnce();
		});
		expect(mocks.toastSuccess).toHaveBeenCalledWith(
			"Other sessions signed out",
		);
	});

	it("redirects to login after revoking the current session", async () => {
		mocks.revoke.mockResolvedValue({ revoked: true, current: true });
		render(<ActiveSessionsCard />);

		fireEvent.click(screen.getAllByRole("button", { name: "Sign out" })[0]);

		await waitFor(() => {
			expect(mocks.navigate).toHaveBeenCalledWith({ to: "/login" });
		});
		expect(mocks.clear).toHaveBeenCalled();
	});
});

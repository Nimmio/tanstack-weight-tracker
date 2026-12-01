import { beforeEach, describe, expect, it, vi } from "vitest";
import { auth } from "#/lib/auth";
import { assertAuthenticated } from "#/lib/session";
import { requireUser } from "#/lib/session.server";

vi.mock("@tanstack/react-start/server", () => ({
	getRequestHeaders: () => new Headers(),
}));

vi.mock("#/lib/auth", () => ({
	auth: {
		api: {
			getSession: vi.fn(),
		},
	},
}));

const getSessionMock = vi.mocked(auth.api.getSession);

describe("requireUser", () => {
	beforeEach(() => {
		getSessionMock.mockReset();
	});

	it("returns the authenticated user", async () => {
		getSessionMock.mockResolvedValue({
			user: {
				id: "user-a",
				name: "Ada",
				email: "ada@example.com",
			},
		} as never);

		await expect(requireUser()).resolves.toEqual({
			id: "user-a",
			name: "Ada",
			email: "ada@example.com",
		});
	});

	it("throws when there is no session", async () => {
		getSessionMock.mockResolvedValue(null);

		await expect(requireUser()).rejects.toThrow("Unauthorized");
	});
});

describe("assertAuthenticated", () => {
	it("returns the user when present", () => {
		const user = { id: "a", name: "A", email: "a@example.com" };
		expect(assertAuthenticated(user)).toBe(user);
	});

	it("redirects anonymous visitors", () => {
		expect(() => assertAuthenticated(null)).toThrow();
	});
});

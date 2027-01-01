import { beforeEach, describe, expect, it, vi } from "vitest";
import { auth } from "#/lib/auth";
import { assertAuthenticated } from "#/lib/session";
import { getSession, requireUser } from "#/lib/session.server";

const mocks = vi.hoisted(() => ({
	getRequestHeaders: vi.fn(() => new Headers()),
}));

vi.mock("@tanstack/react-start/server", () => ({
	getRequestHeaders: mocks.getRequestHeaders,
}));

vi.mock("#/lib/auth", () => ({
	auth: {
		api: {
			getSession: vi.fn(),
		},
	},
}));

const getSessionMock = vi.mocked(auth.api.getSession);

describe("session server helpers", () => {
	beforeEach(() => {
		getSessionMock.mockReset();
		mocks.getRequestHeaders.mockClear();
	});

	it("reads the session with the incoming request headers by default", async () => {
		const requestHeaders = new Headers({ cookie: "session=abc" });
		mocks.getRequestHeaders.mockReturnValue(requestHeaders);
		getSessionMock.mockResolvedValue({
			user: { id: "user-a", name: "Ada", email: "ada@example.com" },
		} as never);

		await getSession();

		expect(mocks.getRequestHeaders).toHaveBeenCalledOnce();
		expect(getSessionMock).toHaveBeenCalledWith({ headers: requestHeaders });
	});

	it("reads the session with explicitly supplied headers", async () => {
		const explicitHeaders = new Headers({ cookie: "session=xyz" });
		getSessionMock.mockResolvedValue(null);

		await expect(getSession(explicitHeaders)).resolves.toBeNull();
		expect(getSessionMock).toHaveBeenCalledWith({ headers: explicitHeaders });
		expect(mocks.getRequestHeaders).not.toHaveBeenCalled();
	});
});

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

	it("passes explicit headers to the session lookup", async () => {
		const headers = new Headers({ cookie: "session=explicit" });
		getSessionMock.mockResolvedValue({
			user: { id: "user-a", name: "Ada", email: "ada@example.com" },
		} as never);

		await requireUser(headers);

		expect(getSessionMock).toHaveBeenCalledWith({ headers });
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

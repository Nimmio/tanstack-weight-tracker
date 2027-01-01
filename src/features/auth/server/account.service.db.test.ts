// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "#/db";
import { auth } from "#/lib/auth";
import { AppError } from "#/lib/errors";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	changePasswordForSession,
	confirmEmailChange,
	listActiveSessions,
	requestEmailChangeForUser,
	revokeOtherSessionsForUser,
	revokeSessionForUser,
} from "./account.service";

const mocks = vi.hoisted(() => ({
	sendEmail: vi.fn(),
	isEmailConfigured: vi.fn(() => true),
	env: {
		BETTER_AUTH_URL: "http://localhost:3000",
		BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-better-auth",
		ALLOW_SIGNUP: true,
		REQUIRE_EMAIL_VERIFICATION: false,
		DISABLE_PWNED_CHECK: true,
		TRUSTED_PROXY_HEADER: undefined as string | undefined,
		TRUSTED_ORIGINS: undefined as string | undefined,
		EMAIL_DEBUG_LOG: false,
		SMTP_URL: "smtp://localhost:1040",
		EMAIL_FROM: "Weight Tracker <noreply@example.com>",
	},
}));

vi.mock("nodemailer", () => ({
	default: { createTransport: vi.fn(() => ({ sendMail: mocks.sendEmail })) },
}));

vi.mock("#/env", () => ({ env: mocks.env }));
vi.mock("#/lib/email", () => ({
	sendEmail: mocks.sendEmail,
	isEmailConfigured: mocks.isEmailConfigured,
	EmailDeliveryError: class EmailDeliveryError extends Error {},
}));

const PASSWORD = "correct-horse-battery";
const USER_AGENT =
	"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36";

async function signUp(email: string) {
	const response = await auth.handler(
		new Request("http://localhost:3000/api/auth/sign-up/email", {
			method: "POST",
			headers: {
				"content-type": "application/json",
				origin: "http://localhost:3000",
				"user-agent": USER_AGENT,
			},
			body: JSON.stringify({
				name: "Test User",
				email,
				password: PASSWORD,
			}),
		}),
	);
	expect(response.status).toBe(200);
	const setCookie = response.headers.get("set-cookie");
	if (!setCookie) throw new Error("sign-up did not set a cookie");
	return { email, headers: new Headers({ cookie: setCookie.split(";")[0] }) };
}

async function signIn(email: string, password: string) {
	const response = await auth.handler(
		new Request("http://localhost:3000/api/auth/sign-in/email", {
			method: "POST",
			headers: {
				"content-type": "application/json",
				origin: "http://localhost:3000",
				"user-agent": USER_AGENT,
			},
			body: JSON.stringify({ email, password }),
		}),
	);
	const setCookie = response.headers.get("set-cookie");
	return {
		status: response.status,
		headers: setCookie
			? new Headers({ cookie: setCookie.split(";")[0] })
			: null,
	};
}

describe("account security", () => {
	beforeEach(async () => {
		await resetDatabase();
		vi.clearAllMocks();
		mocks.isEmailConfigured.mockReturnValue(true);
		mocks.sendEmail.mockResolvedValue({ messageId: "mail-id" });
	});

	it("requires the current password to change the password", async () => {
		const { email, headers } = await signUp("ada@example.com");

		await expect(
			changePasswordForSession(headers, {
				currentPassword: "wrong-password",
				newPassword: "new-correct-horse-battery",
				revokeOtherSessions: false,
			}),
		).rejects.toThrow();
		expect((await signIn(email, PASSWORD)).status).toBe(200);
	});

	it("changes the password and can revoke other sessions", async () => {
		const { email, headers } = await signUp("ada@example.com");
		const other = await signIn(email, PASSWORD);
		expect(other.status).toBe(200);
		if (!other.headers) throw new Error("missing cookie");

		const responseHeaders = await changePasswordForSession(headers, {
			currentPassword: PASSWORD,
			newPassword: "new-correct-horse-battery",
			revokeOtherSessions: true,
		});

		expect(responseHeaders.get("set-cookie")).toBeTruthy();
		expect(await auth.api.getSession({ headers: other.headers })).toBeNull();
		expect((await signIn(email, PASSWORD)).status).not.toBe(200);
		expect((await signIn(email, "new-correct-horse-battery")).status).toBe(200);
	});

	it("requests a confirmation email and keeps the old email until confirmed", async () => {
		const user = await createTestUser({ email: "old@example.com" });

		await requestEmailChangeForUser(user, "new@example.com");

		expect(mocks.sendEmail).toHaveBeenCalledOnce();
		const mail = mocks.sendEmail.mock.calls[0]?.[0] as {
			to: string;
			text: string;
		};
		expect(mail.to).toBe("new@example.com");
		expect(
			(await prisma.user.findUnique({ where: { id: user.id } }))?.email,
		).toBe("old@example.com");
		const token = /token=([A-Za-z0-9_-]+)/.exec(mail.text)?.[1];
		expect(token).toBeTruthy();
		if (!token) throw new Error("missing token");

		expect(await confirmEmailChange(token)).toBe("confirmed");
		const updated = await prisma.user.findUnique({ where: { id: user.id } });
		expect(updated?.email).toBe("new@example.com");
		expect(updated?.emailVerified).toBe(true);
		expect(await confirmEmailChange(token)).toBe("invalid");
	});

	it("consumes the confirmation token atomically under concurrency", async () => {
		const user = await createTestUser({ email: "race@example.com" });
		await requestEmailChangeForUser(user, "new-race@example.com");
		const mail = mocks.sendEmail.mock.calls[0]?.[0] as { text: string };
		const token = /token=([A-Za-z0-9_-]+)/.exec(mail.text)?.[1];
		if (!token) throw new Error("missing token");

		const results = await Promise.all([
			confirmEmailChange(token),
			confirmEmailChange(token),
		]);

		expect(results.filter((result) => result === "confirmed")).toHaveLength(1);
		expect(
			(await prisma.verification.count({
				where: { identifier: { contains: token } },
			})) ?? 0,
		).toBe(0);
	});

	it("rejects an email change to the same or an existing address", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		await createTestUser({ email: "b@example.com" });

		await expect(
			requestEmailChangeForUser(userA, "a@example.com"),
		).rejects.toMatchObject({ code: "INVALID" });
		await expect(
			requestEmailChangeForUser(userA, "b@example.com"),
		).rejects.toMatchObject({ code: "CONFLICT" });
		expect(mocks.sendEmail).not.toHaveBeenCalled();
	});

	it("localizes the confirmation email for the requested locale", async () => {
		const user = await createTestUser({ email: "de@example.com" });

		await requestEmailChangeForUser(user, "neu@example.com", "de");

		const mail = mocks.sendEmail.mock.calls[0]?.[0] as {
			subject: string;
			text: string;
		};
		expect(mail.subject).toBe(
			"Bestätige deine neue Gewichtstracker-E-Mail-Adresse",
		);
		expect(mail.text).toContain("Bestätige deine neue E-Mail-Adresse:");
	});

	it("notifies the old address and revokes other sessions after confirmation", async () => {
		const oldEmail = "old-notify@example.com";
		const newEmail = "new-notify@example.com";
		const { headers: currentHeaders } = await signUp(oldEmail);
		const other = await signIn(oldEmail, PASSWORD);
		if (!other.headers) throw new Error("missing cookie");
		const user = await prisma.user.findUnique({ where: { email: oldEmail } });
		if (!user) throw new Error("missing user");

		await requestEmailChangeForUser(user, newEmail);
		const requestMail = mocks.sendEmail.mock.calls[0]?.[0] as { text: string };
		const token = /token=([A-Za-z0-9_-]+)/.exec(requestMail.text)?.[1];
		if (!token) throw new Error("missing token");
		mocks.sendEmail.mockClear();

		expect(
			await confirmEmailChange(token, {
				locale: "de",
				headers: currentHeaders,
			}),
		).toBe("confirmed");

		expect(mocks.sendEmail).toHaveBeenCalledOnce();
		const notice = mocks.sendEmail.mock.calls[0]?.[0] as {
			to: string;
			subject: string;
			text: string;
		};
		expect(notice.to).toBe(oldEmail);
		expect(notice.subject).toBe(
			"Deine Gewichtstracker-E-Mail-Adresse wurde geändert",
		);
		expect(notice.text).toContain(newEmail);
		expect(
			await auth.api.getSession({ headers: currentHeaders }),
		).not.toBeNull();
		expect(await auth.api.getSession({ headers: other.headers })).toBeNull();
	});

	it("revokes all sessions when the confirmation has no current session", async () => {
		const email = "all-sessions@example.com";
		const { headers: first } = await signUp(email);
		const second = await signIn(email, PASSWORD);
		if (!second.headers) throw new Error("missing cookie");
		const user = await prisma.user.findUnique({ where: { email } });
		if (!user) throw new Error("missing user");

		await requestEmailChangeForUser(user, "all-sessions-new@example.com");
		const mail = mocks.sendEmail.mock.calls[0]?.[0] as { text: string };
		const token = /token=([A-Za-z0-9_-]+)/.exec(mail.text)?.[1];
		if (!token) throw new Error("missing token");

		expect(await confirmEmailChange(token)).toBe("confirmed");

		expect(await auth.api.getSession({ headers: first })).toBeNull();
		expect(await auth.api.getSession({ headers: second.headers })).toBeNull();
	});

	it("keeps the email change confirmed when the old-address notice fails", async () => {
		const user = await createTestUser({ email: "notice-fail@example.com" });
		await requestEmailChangeForUser(user, "notice-fail-new@example.com");
		const mail = mocks.sendEmail.mock.calls[0]?.[0] as { text: string };
		const token = /token=([A-Za-z0-9_-]+)/.exec(mail.text)?.[1];
		if (!token) throw new Error("missing token");
		mocks.sendEmail.mockRejectedValueOnce(new Error("smtp down"));
		const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

		expect(await confirmEmailChange(token)).toBe("confirmed");
		expect(
			(await prisma.user.findUnique({ where: { id: user.id } }))?.email,
		).toBe("notice-fail-new@example.com");
		expect(errorLog).toHaveBeenCalledWith(
			"[email] Failed to send email-changed notice",
		);
	});

	it("requires configured email to request an email change", async () => {
		const user = await createTestUser({ email: "a@example.com" });
		mocks.isEmailConfigured.mockReturnValue(false);

		await expect(
			requestEmailChangeForUser(user, "new@example.com"),
		).rejects.toMatchObject({ code: "INVALID" });
	});

	it("lists sessions without tokens and revokes a single session", async () => {
		const first = await signUp("ada@example.com");
		const second = await signIn(first.email, PASSWORD);
		if (!second.headers) throw new Error("missing cookie");

		const sessions = await listActiveSessions(first.headers);
		expect(sessions).toHaveLength(2);
		expect(sessions.filter((session) => session.current)).toHaveLength(1);
		expect(sessions[0]?.device).toBe("Chrome · Linux");
		for (const session of sessions) {
			expect("token" in session).toBe(false);
		}

		const other = sessions.find((session) => !session.current);
		if (!other) throw new Error("missing other session");
		expect(await revokeSessionForUser(first.headers, other.id)).toEqual({
			revoked: true,
			current: false,
		});
		expect(await auth.api.getSession({ headers: second.headers })).toBeNull();
		expect(await listActiveSessions(first.headers)).toHaveLength(1);
	});

	it("cannot revoke another user's session", async () => {
		const userA = await signUp("a@example.com");
		const userB = await signUp("b@example.com");
		const sessionsA = await listActiveSessions(userA.headers);
		const sessionA = sessionsA[0];
		if (!sessionA) throw new Error("missing session");

		await expect(
			revokeSessionForUser(userB.headers, sessionA.id),
		).rejects.toBeInstanceOf(AppError);
		expect(await listActiveSessions(userA.headers)).toHaveLength(1);
	});

	it("revokes all other sessions while keeping the current one", async () => {
		const first = await signUp("ada@example.com");
		const second = await signIn(first.email, PASSWORD);
		if (!second.headers) throw new Error("missing cookie");

		const result = await revokeOtherSessionsForUser(first.headers);

		expect(result.revoked).toBe(1);
		expect(await auth.api.getSession({ headers: second.headers })).toBeNull();
		expect(await listActiveSessions(first.headers)).toHaveLength(1);
	});
});

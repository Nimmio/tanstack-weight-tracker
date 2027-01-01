import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "#/db";
import { env } from "#/env";
import { auth } from "#/lib/auth";
import { type EmailLocale, isEmailConfigured, sendEmail } from "#/lib/email";
import { AppError } from "#/lib/errors";
import { m } from "#/paraglide/messages";
import { describeDevice } from "../device";
import type { ChangePasswordInput } from "../schemas";

const EMAIL_CHANGE_TTL_MS = 60 * 60 * 1000;
const EMAIL_CHANGE_PREFIX = "change-email:";

/** Safe active-session representation exposed to the settings UI. */
export type ActiveSessionDto = {
	id: string;
	device: string | null;
	ipAddress: string | null;
	createdAt: string;
	updatedAt: string;
	expiresAt: string;
	current: boolean;
};

type EmailChangePayload = {
	userId: string;
	oldEmail: string;
	newEmail: string;
};

/**
 * Changes the password for the session identified by request headers. The
 * Better Auth API verifies the current password and enforces password rules.
 *
 * @param headers - Request headers with the current session cookie.
 * @param input - Current password, new password, and revoke option.
 * @returns Response headers carrying any refreshed session cookie.
 */
export async function changePasswordForSession(
	headers: Headers,
	input: ChangePasswordInput,
): Promise<Headers> {
	const result = await auth.api.changePassword({
		headers,
		body: input,
		returnHeaders: true,
	});
	return result.headers;
}

/**
 * Verifies the signed-in user's current password.
 *
 * @param headers - Request headers with the session cookie.
 * @param password - Password to verify.
 */
export async function verifyPasswordForSession(
	headers: Headers,
	password: string,
): Promise<void> {
	await auth.api.verifyPassword({ headers, body: { password } });
}

/**
 * Creates a one-time email-change token and sends a confirmation link to the
 * new address. The account keeps its old email until the link is confirmed.
 *
 * @param user - Existing user id and email.
 * @param newEmailRaw - Requested new email address.
 * @param locale - Recipient language for the confirmation email.
 */
export async function requestEmailChangeForUser(
	user: { id: string; email: string },
	newEmailRaw: string,
	locale: EmailLocale = "en",
): Promise<void> {
	if (!isEmailConfigured()) {
		throw new AppError("Email is not configured", "INVALID");
	}
	const newEmail = newEmailRaw.trim().toLowerCase();
	const oldEmail = user.email.toLowerCase();
	if (newEmail === oldEmail) {
		throw new AppError("Email is the same", "INVALID");
	}
	const existing = await prisma.user.findUnique({ where: { email: newEmail } });
	if (existing && existing.id !== user.id) {
		throw new AppError("Email already in use", "CONFLICT");
	}

	const token = randomBytes(24).toString("base64url");
	const rowId = randomUUID();
	const payload: EmailChangePayload = {
		userId: user.id,
		oldEmail,
		newEmail,
	};
	await prisma.verification.create({
		data: {
			id: rowId,
			identifier: `${EMAIL_CHANGE_PREFIX}${token}`,
			value: JSON.stringify(payload),
			expiresAt: new Date(Date.now() + EMAIL_CHANGE_TTL_MS),
		},
	});

	const baseUrl = env.BETTER_AUTH_URL.replace(/\/$/, "");
	const confirmUrl = `${baseUrl}/api/account/confirm-email?token=${token}`;
	try {
		await sendEmail({
			to: newEmail,
			subject: m.email_change_subject({}, { locale }),
			text: m.email_change_body({ url: confirmUrl }, { locale }),
		});
	} catch {
		await prisma.verification.deleteMany({ where: { id: rowId } });
		throw new AppError("Unable to send confirmation email", "INVALID");
	}
}

/** Options for confirming an email change. */
export type ConfirmEmailChangeOptions = {
	/** Language for the security notice sent to the old address. */
	locale?: EmailLocale;
	/** Request headers used to identify the session that should be kept. */
	headers?: Headers;
};

/**
 * Notifies the old address after an email change. Failures are logged without
 * recipient data or message content because the change has already committed.
 *
 * @param oldEmail - Previous address that receives the security notice.
 * @param newEmail - Newly confirmed address shown in the notice.
 * @param locale - Recipient language for the notice.
 */
async function notifyOldEmailChanged(
	oldEmail: string,
	newEmail: string,
	locale: EmailLocale,
): Promise<void> {
	if (!isEmailConfigured()) return;
	try {
		await sendEmail({
			to: oldEmail,
			subject: m.email_changed_subject({}, { locale }),
			text: m.email_changed_body({ email: newEmail }, { locale }),
		});
	} catch {
		console.error("[email] Failed to send email-changed notice");
	}
}

/**
 * Confirms a pending email change and updates the user's email address.
 *
 * @param token - Token from the confirmation link.
 * @param options - Locale for the old-address notice and headers for keeping
 * the current session.
 * @returns The result status for the confirmation page.
 */
export async function confirmEmailChange(
	token: string,
	options: ConfirmEmailChangeOptions = {},
): Promise<"confirmed" | "invalid" | "email_taken"> {
	const locale = options.locale ?? "en";
	const row = await prisma.verification.findFirst({
		where: { identifier: `${EMAIL_CHANGE_PREFIX}${token}` },
	});
	if (!row) return "invalid";
	if (row.expiresAt.getTime() <= Date.now()) {
		await prisma.verification.deleteMany({ where: { id: row.id } });
		return "invalid";
	}

	let payload: EmailChangePayload;
	try {
		const parsed = JSON.parse(row.value) as Partial<EmailChangePayload>;
		if (
			typeof parsed.userId !== "string" ||
			typeof parsed.oldEmail !== "string" ||
			typeof parsed.newEmail !== "string"
		) {
			throw new Error("Invalid payload");
		}
		payload = {
			userId: parsed.userId,
			oldEmail: parsed.oldEmail,
			newEmail: parsed.newEmail,
		};
	} catch {
		await prisma.verification.deleteMany({ where: { id: row.id } });
		return "invalid";
	}

	const user = await prisma.user.findUnique({ where: { id: payload.userId } });
	if (!user || user.email.toLowerCase() !== payload.oldEmail) {
		await prisma.verification.deleteMany({ where: { id: row.id } });
		return "invalid";
	}

	const existing = await prisma.user.findUnique({
		where: { email: payload.newEmail },
	});
	if (existing && existing.id !== user.id) {
		await prisma.verification.deleteMany({ where: { id: row.id } });
		return "email_taken";
	}

	let currentSessionId: string | null = null;
	if (options.headers) {
		try {
			const current = await auth.api.getSession({
				headers: options.headers,
			});
			currentSessionId = current?.session?.id ?? null;
		} catch {
			// An invalid or expired cookie simply means no current session to keep.
			currentSessionId = null;
		}
	}

	let outcome: "confirmed" | "invalid" | "email_taken";
	try {
		outcome = await prisma.$transaction(async (tx) => {
			// Consume the verification row atomically first: only the request that
			// deletes it (count === 1) may proceed, so concurrent confirmations
			// cannot both apply the email change.
			const consumed = await tx.verification.deleteMany({
				where: { id: row.id },
			});
			if (consumed.count !== 1) return "invalid" as const;
			await tx.user.update({
				where: { id: user.id },
				data: { email: payload.newEmail, emailVerified: true },
			});
			// Changing the primary identifier rotates trust: revoke every other
			// session. When the link was opened without a signed-in browser there
			// is no current session to keep, so all sessions are revoked as the
			// safe default; the user signs in again with the new address.
			await tx.session.deleteMany({
				where: {
					userId: user.id,
					...(currentSessionId ? { id: { not: currentSessionId } } : {}),
				},
			});
			return "confirmed" as const;
		});
	} catch (error) {
		const code =
			typeof error === "object" && error !== null && "code" in error
				? error.code
				: undefined;
		if (code === "P2002") {
			await prisma.verification.deleteMany({ where: { id: row.id } });
			return "email_taken";
		}
		throw error;
	}

	if (outcome === "confirmed") {
		await notifyOldEmailChanged(payload.oldEmail, payload.newEmail, locale);
	}
	return outcome;
}

/**
 * Lists the current user's active sessions without exposing session tokens.
 *
 * @param headers - Request headers with the current session cookie.
 * @returns Active sessions with a current-session flag.
 */
export async function listActiveSessions(
	headers: Headers,
): Promise<ActiveSessionDto[]> {
	const session = await auth.api.getSession({ headers });
	if (!session?.session) {
		throw new AppError("Unauthorized", "UNAUTHORIZED");
	}
	const rows = await prisma.session.findMany({
		where: { userId: session.user.id, expiresAt: { gt: new Date() } },
		orderBy: { updatedAt: "desc" },
	});
	return rows.map((row) => ({
		id: row.id,
		device: describeDevice(row.userAgent),
		ipAddress: row.ipAddress,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
		expiresAt: row.expiresAt.toISOString(),
		current: row.id === session.session.id,
	}));
}

/**
 * Revokes one of the current user's sessions. Scoped by user ID, so another
 * user's session cannot be revoked even when its ID is known.
 *
 * @param headers - Request headers with the current session cookie.
 * @param sessionId - Session row ID to revoke.
 * @returns Whether the session was the current one.
 */
export async function revokeSessionForUser(
	headers: Headers,
	sessionId: string,
): Promise<{ revoked: boolean; current: boolean }> {
	const session = await auth.api.getSession({ headers });
	if (!session?.session) {
		throw new AppError("Unauthorized", "UNAUTHORIZED");
	}
	const result = await prisma.session.deleteMany({
		where: { id: sessionId, userId: session.user.id },
	});
	if (result.count !== 1) {
		throw new AppError("Not found", "NOT_FOUND");
	}
	return {
		revoked: true,
		current: sessionId === session.session.id,
	};
}

/**
 * Revokes every session for the current user except the current one.
 *
 * @param headers - Request headers with the current session cookie.
 * @returns Number of other sessions removed.
 */
export async function revokeOtherSessionsForUser(
	headers: Headers,
): Promise<{ revoked: number }> {
	const session = await auth.api.getSession({ headers });
	if (!session?.session) {
		throw new AppError("Unauthorized", "UNAUTHORIZED");
	}
	const result = await prisma.session.deleteMany({
		where: {
			userId: session.user.id,
			id: { not: session.session.id },
		},
	});
	return { revoked: result.count };
}

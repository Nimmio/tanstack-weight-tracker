import { createServerFn } from "@tanstack/react-start";
import {
	getRequestHeaders,
	setResponseHeader,
} from "@tanstack/react-start/server";
import { z } from "zod";
import { emailLocaleFromHeaders } from "#/lib/email";
import { AppError } from "#/lib/errors";
import { assertRateLimit, productionLimit } from "#/lib/limits";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { idSchema } from "#/lib/validation";
import { changeEmailSchema, changePasswordSchema } from "../schemas";
import {
	changePasswordForSession,
	listActiveSessions,
	requestEmailChangeForUser,
	revokeOtherSessionsForUser,
	revokeSessionForUser,
	verifyPasswordForSession,
} from "./account.service";

const ACCOUNT_WINDOW_SECONDS = 15 * 60;
const ACCOUNT_MAX = productionLimit(5);

/**
 * Reads a Better Auth error code from a thrown API error.
 *
 * @param error - Caught error.
 * @returns The error code, or undefined.
 */
function authErrorCode(error: unknown): string | undefined {
	if (typeof error !== "object" || error === null || !("body" in error)) {
		return undefined;
	}
	const body = error.body;
	if (typeof body !== "object" || body === null || !("code" in body)) {
		return undefined;
	}
	return typeof body.code === "string" ? body.code : undefined;
}

/**
 * Maps Better Auth errors into safe application errors.
 *
 * @param error - Caught error.
 * @param fallback - Generic message when no mapping applies.
 * @returns An AppError safe to send to the client.
 */
function mapAccountError(error: unknown, fallback: string): AppError {
	if (error instanceof AppError) return error;
	const code = authErrorCode(error);
	if (code === "INVALID_PASSWORD") {
		return new AppError("Invalid password", "INVALID");
	}
	if (code === "PASSWORD_COMPROMISED") {
		return new AppError(
			"The password you entered has been compromised. Please choose a different password.",
			"INVALID",
		);
	}
	if (code === "TOO_MANY_REQUESTS") {
		return new AppError(
			"Too many attempts. Try again later.",
			"TOO_MANY_REQUESTS",
		);
	}
	return new AppError(fallback, "INVALID");
}

/** Changes the current user's password after verifying the current one. */
export const changePassword = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(changePasswordSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		await assertRateLimit(
			`change-password:${user.id}`,
			ACCOUNT_WINDOW_SECONDS,
			ACCOUNT_MAX,
			"Too many attempts. Try again later.",
		);

		const headers = getRequestHeaders();
		try {
			const responseHeaders = await changePasswordForSession(headers, data);
			const cookie = responseHeaders.get("set-cookie");
			if (cookie) {
				setResponseHeader("set-cookie", cookie);
			}
			return { changed: true };
		} catch (error) {
			throw mapAccountError(error, "Unable to change password");
		}
	});

/** Requests an email-address change after re-verifying the password. */
export const requestEmailChange = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(changeEmailSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		await assertRateLimit(
			`change-email:${user.id}`,
			ACCOUNT_WINDOW_SECONDS,
			ACCOUNT_MAX,
			"Too many attempts. Try again later.",
		);

		const headers = getRequestHeaders();
		try {
			await verifyPasswordForSession(headers, data.currentPassword);
		} catch {
			throw new AppError("Invalid password", "INVALID");
		}

		try {
			await requestEmailChangeForUser(
				user,
				data.newEmail,
				emailLocaleFromHeaders(headers),
			);
			return { requested: true };
		} catch (error) {
			throw mapAccountError(error, "Unable to request email change");
		}
	});

/** Lists the current user's active sessions. */
export const listSessions = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		await requireUser();
		return listActiveSessions(getRequestHeaders());
	});

/** Revokes one of the current user's sessions. */
export const revokeSession = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(z.object({ id: idSchema }))
	.handler(async ({ data }) => {
		await requireUser();
		return revokeSessionForUser(getRequestHeaders(), data.id);
	});

/** Revokes all of the current user's other sessions. */
export const revokeOtherSessions = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.handler(async () => {
		await requireUser();
		return revokeOtherSessionsForUser(getRequestHeaders());
	});

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { isPasswordCompromised } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { m } from "#/paraglide/messages";
import { prisma } from "../db";
import { env } from "../env";
import {
	EmailDeliveryError,
	emailLocaleFromRequest,
	isEmailConfigured,
	sendEmail,
} from "./email";
import { productionLimit } from "./limits";
import { consumeRateLimit } from "./rate-limit";

const requireEmailVerification =
	env.EMAIL_ENABLED && env.REQUIRE_EMAIL_VERIFICATION;
const SIGN_IN_WINDOW_SECONDS = 60;
const SIGN_IN_MAX_ATTEMPTS = productionLimit(5);

const PASSWORD_CHECK_PATHS = new Set([
	"/sign-up/email",
	"/change-password",
	"/reset-password",
]);

/**
 * Reads the optional comma separated trusted-origin list.
 *
 * @param value - Raw `TRUSTED_ORIGINS` value.
 * @returns The configured origins, without duplicates.
 */
function parseTrustedOrigins(value: string | undefined): string[] {
	if (!value) return [];
	const origins = value
		.split(",")
		.map((origin) => origin.trim())
		.filter(Boolean);
	return [...new Set(origins)];
}

/**
 * Logs an email delivery failure without the message body or token URL. Only
 * the sanitized provider code is recorded.
 *
 * @param kind - Email purpose for the log line, for example `reset`.
 * @param error - Error caught from the background send.
 */
function logEmailFailure(kind: string, error: unknown): void {
	const code = error instanceof EmailDeliveryError ? error.code : undefined;
	console.error(
		`[email] Failed to send ${kind} email${code ? ` (${code})` : ""}`,
	);
}

/**
 * Per-account sign-in throttle and the HaveIBeenPwned password check.
 *
 * The password check fails open so sign-up still works on an offline LAN. Only
 * a 5-character hash prefix is sent to the external service.
 */
const guardAuthRequests = createAuthMiddleware(async (ctx) => {
	const signInBody = ctx.body as { email?: unknown } | undefined;
	const email = signInBody?.email;
	if (
		ctx.path === "/sign-in/email" &&
		typeof email === "string" &&
		email.trim().length > 0
	) {
		const allowed = await consumeRateLimit(
			`sign-in-email:${email.trim().toLowerCase()}`,
			SIGN_IN_WINDOW_SECONDS,
			SIGN_IN_MAX_ATTEMPTS,
		);
		if (!allowed) {
			throw new APIError("TOO_MANY_REQUESTS", {
				message: "Too many sign-in attempts for this account. Try again later.",
				code: "TOO_MANY_REQUESTS",
			});
		}
	}

	if (env.DISABLE_PWNED_CHECK) return;
	if (!ctx.path || !PASSWORD_CHECK_PATHS.has(ctx.path)) return;

	const body = ctx.body as { password?: unknown } | undefined;
	const password = body?.password;
	if (typeof password !== "string" || password.length === 0) return;

	let compromised: boolean;
	try {
		compromised = await isPasswordCompromised(password);
	} catch (error) {
		console.error(
			"[auth] HaveIBeenPwned check failed; allowing password",
			error,
		);
		return;
	}

	if (compromised) {
		throw new APIError("BAD_REQUEST", {
			message:
				"The password you entered has been compromised. Please choose a different password.",
			code: "PASSWORD_COMPROMISED",
		});
	}
});

/**
 * Better Auth server instance. Email/password is the only enabled provider for
 * the first release; OAuth can be added later without changing the data model.
 *
 * Rate limits are stored in PostgreSQL so they survive restarts and apply
 * across server instances. Development and e2e runs use much higher limits so
 * test suites are not throttled.
 */
export const auth = betterAuth({
	database: prismaAdapter(prisma, { provider: "postgresql" }),
	baseURL: env.BETTER_AUTH_URL,
	secret: env.BETTER_AUTH_SECRET,
	trustedOrigins: [
		env.BETTER_AUTH_URL,
		...parseTrustedOrigins(env.TRUSTED_ORIGINS),
	],
	emailAndPassword: {
		enabled: true,
		disableSignUp: !env.ALLOW_SIGNUP,
		minPasswordLength: 8,
		maxPasswordLength: 128,
		requireEmailVerification,
		revokeSessionsOnPasswordReset: true,
		sendResetPassword: async ({ user, url }, request) => {
			if (!isEmailConfigured()) return;
			// Fire-and-forget keeps the response timing identical for known and
			// unknown addresses; failures are logged without exposing the token.
			const locale = emailLocaleFromRequest(request);
			void sendEmail({
				to: user.email,
				subject: m.email_reset_subject({}, { locale }),
				text: m.email_reset_body({ url }, { locale }),
			}).catch((error) => logEmailFailure("reset", error));
		},
	},
	emailVerification: {
		sendOnSignUp: requireEmailVerification,
		sendVerificationEmail: async ({ user, url }, request) => {
			if (!isEmailConfigured()) return;
			const locale = emailLocaleFromRequest(request);
			void sendEmail({
				to: user.email,
				subject: m.email_verify_subject({}, { locale }),
				text: m.email_verify_body({ url }, { locale }),
			}).catch((error) => logEmailFailure("verification", error));
		},
	},
	rateLimit: {
		enabled: true,
		storage: "database",
		window: 60,
		max: productionLimit(100),
		customRules: {
			"/sign-in/email": { window: 60, max: productionLimit(5) },
			"/sign-up/email": { window: 3600, max: productionLimit(5) },
			"/request-password-reset": {
				window: 3600,
				max: productionLimit(3),
			},
		},
	},
	hooks: {
		before: guardAuthRequests,
	},
	advanced: {
		ipAddress: {
			// Trust a forwarded header only when the operator names the proxy
			// header explicitly. With no proxy the header list is empty, so
			// Better Auth falls back to one coarse shared bucket per path and a
			// client cannot mint a fresh bucket with a random header value.
			ipAddressHeaders: env.TRUSTED_PROXY_HEADER
				? [env.TRUSTED_PROXY_HEADER]
				: [],
		},
	},
	plugins: [tanstackStartCookies()],
});

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { isPasswordCompromised } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { initializeSettingsLocale } from "#/features/settings/server/settings.repo";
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
import { logError } from "./logging";
import { consumeRateLimit } from "./rate-limit";

const requireEmailVerification =
	env.EMAIL_ENABLED && env.REQUIRE_EMAIL_VERIFICATION;
const SIGN_IN_WINDOW_SECONDS = 60;
const SIGN_IN_MAX_ATTEMPTS = productionLimit(5);
const SIGN_UP_WINDOW_SECONDS = 3600;
const SIGN_UP_MAX_ATTEMPTS = productionLimit(5);
const PASSWORD_RESET_WINDOW_SECONDS = 3600;
const PASSWORD_RESET_MAX_ATTEMPTS = productionLimit(3);

/**
 * Per-account buckets for auth endpoints that take an email address. These use
 * the submitted email instead of the client IP so they still protect a victim
 * account when no trusted proxy header is configured (the IP would be
 * `"unknown"` for everyone).
 */
const EMAIL_RATE_RULES: Record<
	string,
	{ keyPrefix: string; windowSeconds: number; max: number; message: string }
> = {
	"/sign-in/email": {
		keyPrefix: "sign-in-email",
		windowSeconds: SIGN_IN_WINDOW_SECONDS,
		max: SIGN_IN_MAX_ATTEMPTS,
		message: "Too many sign-in attempts for this account. Try again later.",
	},
	"/sign-up/email": {
		keyPrefix: "sign-up-email",
		windowSeconds: SIGN_UP_WINDOW_SECONDS,
		max: SIGN_UP_MAX_ATTEMPTS,
		message: "Too many sign-up attempts for this account. Try again later.",
	},
	"/request-password-reset": {
		keyPrefix: "password-reset-email",
		windowSeconds: PASSWORD_RESET_WINDOW_SECONDS,
		max: PASSWORD_RESET_MAX_ATTEMPTS,
		message: "Too many reset requests for this account. Try again later.",
	},
};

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
	const requestBody = ctx.body as { email?: unknown } | undefined;
	const email = requestBody?.email;
	const rule = ctx.path ? EMAIL_RATE_RULES[ctx.path] : undefined;
	if (rule && typeof email === "string" && email.trim().length > 0) {
		const allowed = await consumeRateLimit(
			`${rule.keyPrefix}:${email.trim().toLowerCase()}`,
			rule.windowSeconds,
			rule.max,
		);
		if (!allowed) {
			throw new APIError("TOO_MANY_REQUESTS", {
				message: rule.message,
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
		logError("[auth] HaveIBeenPwned check failed; allowing password:", error);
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
	// Better Auth's built-in limiter keys on the client IP. Without a trusted
	// proxy header that IP is unknown for every caller, so enabling it would
	// create one shared per-path bucket that anyone could exhaust to lock out
	// everyone (a trivial DoS). When no proxy is configured, rely on the
	// per-account buckets in guardAuthRequests instead; when a proxy is
	// configured the IP is trustworthy and the built-in limits add per-IP
	// protection on top.
	databaseHooks: {
		user: {
			create: {
				after: async (user, context) => {
					// Persist the signup language so cron emails can be localized later.
					// Never fail sign-up when settings initialization fails.
					try {
						const locale = emailLocaleFromRequest(
							context?.request ?? undefined,
						);
						await initializeSettingsLocale(user.id, locale);
					} catch (error) {
						console.error("[auth] Failed to initialize settings locale", error);
					}
				},
			},
		},
	},
	rateLimit: {
		enabled: Boolean(env.TRUSTED_PROXY_HEADER),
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

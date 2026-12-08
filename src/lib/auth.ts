import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { isPasswordCompromised } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { prisma } from "../db";
import { env } from "../env";
import { sendEmail } from "./email";

const isProduction = process.env.NODE_ENV === "production";

const PASSWORD_CHECK_PATHS = new Set([
	"/sign-up/email",
	"/change-password",
	"/reset-password",
]);

/**
 * Rejects known-breached passwords without making sign-up unavailable when
 * HaveIBeenPwned is unreachable. Only a 5-character hash prefix is sent.
 */
const checkCompromisedPassword = createAuthMiddleware(async (ctx) => {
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
	trustedOrigins: [env.BETTER_AUTH_URL],
	emailAndPassword: {
		enabled: true,
		minPasswordLength: 12,
		maxPasswordLength: 128,
		requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION,
		revokeSessionsOnPasswordReset: true,
		sendResetPassword: async ({ user, url }) => {
			void sendEmail({
				to: user.email,
				subject: "Reset your Weight Tracker password",
				text: `Choose a new password: ${url}`,
			}).catch((error) => {
				console.error("[email] Failed to send reset email", error);
			});
		},
	},
	emailVerification: {
		sendOnSignUp: env.REQUIRE_EMAIL_VERIFICATION,
		sendVerificationEmail: async ({ user, url }) => {
			void sendEmail({
				to: user.email,
				subject: "Verify your Weight Tracker email",
				text: `Verify your email: ${url}`,
			}).catch((error) => {
				console.error("[email] Failed to send verification email", error);
			});
		},
	},
	rateLimit: {
		enabled: true,
		storage: "database",
		window: 60,
		max: isProduction ? 100 : 1000,
		customRules: {
			"/sign-in/email": { window: 60, max: isProduction ? 5 : 1000 },
			"/sign-up/email": { window: 3600, max: isProduction ? 5 : 1000 },
			"/request-password-reset": { window: 3600, max: isProduction ? 3 : 1000 },
		},
	},
	hooks: {
		before: checkCompromisedPassword,
	},
	advanced: {
		ipAddress: {
			// The reverse proxy must overwrite this header with the real client
			// IP. A multi-value header is rejected by Better Auth unless
			// trusted proxies are configured.
			ipAddressHeaders: ["x-forwarded-for"],
		},
	},
	plugins: [tanstackStartCookies()],
});

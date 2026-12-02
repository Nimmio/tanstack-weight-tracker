import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { prisma } from "../db";
import { env } from "../env";

const isProduction = process.env.NODE_ENV === "production";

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

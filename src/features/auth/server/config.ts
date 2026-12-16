import { createServerFn } from "@tanstack/react-start";
import { env } from "#/env";
import { isEmailConfigured } from "#/lib/email";

/**
 * Returns public auth feature flags for the current deployment. Server
 * functions keep server-only environment values out of the client bundle.
 */
export const getAuthConfig = createServerFn({ method: "GET" }).handler(
	async () => ({
		allowSignup: env.ALLOW_SIGNUP,
		emailConfigured: isEmailConfigured(),
		emailVerificationRequired:
			env.EMAIL_ENABLED && env.REQUIRE_EMAIL_VERIFICATION,
	}),
);

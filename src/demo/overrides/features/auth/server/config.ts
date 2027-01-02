import { demoFn } from "#/demo/server-fn";
import type * as real from "#/features/auth/server/config";

/** No sign-up and no email in the demo. */
export const getAuthConfig = demoFn<typeof real.getAuthConfig>(() => ({
	allowSignup: false,
	emailConfigured: false,
	emailVerificationRequired: false,
}));

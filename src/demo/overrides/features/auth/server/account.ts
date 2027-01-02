import { unavailableFn } from "#/demo/server-fn";
import type * as real from "#/features/auth/server/account";

/** Passwords, email, and sessions need a server and are hidden in the demo. */
export const changePassword = unavailableFn<typeof real.changePassword>();
export const requestEmailChange =
	unavailableFn<typeof real.requestEmailChange>();
export const listSessions = unavailableFn<typeof real.listSessions>();
export const revokeSession = unavailableFn<typeof real.revokeSession>();
export const revokeOtherSessions =
	unavailableFn<typeof real.revokeOtherSessions>();

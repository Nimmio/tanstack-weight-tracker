import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { safeErrors } from "./safe-errors";
import type { SessionUser } from "./session.server";

export type { SessionUser };

/**
 * Redirects anonymous visitors to the login page.
 *
 * @param user - The user resolved by a route's `beforeLoad`.
 * @returns The same user when authenticated.
 * @throws A TanStack Router redirect when the user is missing.
 */
export function assertAuthenticated(user: SessionUser | null): SessionUser {
	if (!user) {
		throw redirect({ to: "/login" });
	}

	return user;
}

/**
 * Server function used by the authenticated layout to resolve the current user.
 * The server-only module is imported inside the handler so it never reaches the
 * client bundle.
 */
export const getCurrentUser = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async (): Promise<SessionUser | null> => {
		const { requireUser } = await import("./session.server");
		try {
			return await requireUser();
		} catch {
			return null;
		}
	});

import { getRequestHeaders } from "@tanstack/react-start/server";
import { auth } from "./auth";
import { AppError } from "./errors";

export type SessionUser = {
	id: string;
	name: string;
	email: string;
};

/**
 * Reads the current better-auth session on the server.
 *
 * @param headers - Request headers containing the session cookie.
 * @returns The session, or null when the request is anonymous.
 */
export async function getSession(headers: Headers = getRequestHeaders()) {
	return auth.api.getSession({ headers });
}

/**
 * Requires an authenticated user. Every server function must call this before
 * touching the database.
 *
 * @param headers - Request headers containing the session cookie.
 * @returns The authenticated user.
 * @throws Error when there is no valid session.
 */
export async function requireUser(
	headers: Headers = getRequestHeaders(),
): Promise<SessionUser> {
	const session = await getSession(headers);

	if (!session?.user) {
		throw new AppError("Unauthorized", "UNAUTHORIZED");
	}

	return {
		id: session.user.id,
		name: session.user.name,
		email: session.user.email,
	};
}

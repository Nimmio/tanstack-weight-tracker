/** Auth endpoints that set a password, with the body field holding it. */
const PASSWORD_FIELDS = new Map([
	["/sign-up/email", "password"],
	["/change-password", "newPassword"],
	["/reset-password", "newPassword"],
]);

/**
 * Picks the new password out of an auth request so it can be checked against
 * known data leaks.
 *
 * @param path - Better Auth endpoint path.
 * @param body - Untrusted request body.
 * @returns The password to check, or null when the request sets none.
 */
export function passwordToCheck(
	path: string | undefined,
	body: unknown,
): string | null {
	const field = path ? PASSWORD_FIELDS.get(path) : undefined;
	if (!field || typeof body !== "object" || body === null) return null;
	const password = (body as Record<string, unknown>)[field];
	return typeof password === "string" && password.length > 0 ? password : null;
}

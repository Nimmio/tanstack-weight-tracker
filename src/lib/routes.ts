const PUBLIC_PATHS = [
	"/login",
	"/signup",
	"/forgot-password",
	"/reset-password",
];

/**
 * Returns true for pages that are visible when logged out.
 *
 * @param pathname - The current route pathname.
 * @returns True when the path is a public auth screen.
 */
export function isPublicPath(pathname: string): boolean {
	return PUBLIC_PATHS.includes(pathname);
}

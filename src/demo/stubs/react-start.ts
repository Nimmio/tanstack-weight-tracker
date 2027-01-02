/**
 * Replaces `@tanstack/react-start` in the demo. Shared modules such as
 * `#/lib/safe-errors` define middleware next to helpers the browser needs; the
 * middleware itself never runs here.
 *
 * @returns A builder that does nothing.
 */
export function createMiddleware() {
	return { server: () => ({}) };
}

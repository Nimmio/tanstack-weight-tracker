import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "#/env";

/**
 * Signs a subject (for example a user ID) for a specific purpose using the
 * shared auth secret. The HMAC input stays `${purpose}:${subject}` so tokens
 * issued by older versions of the unsubscribe links remain valid.
 *
 * @param purpose - Namespace that prevents cross-use of tokens between links.
 * @param subject - The value being signed.
 * @returns The base64url HMAC signature.
 */
function sign(purpose: string, subject: string): string {
	return createHmac("sha256", env.BETTER_AUTH_SECRET)
		.update(`${purpose}:${subject}`)
		.digest("base64url");
}

/**
 * Creates a signed `<base64url(subject)>.<base64url(hmac)>` token.
 *
 * @param purpose - Namespace for the token's use.
 * @param subject - The value being signed.
 * @returns A URL-safe token.
 */
export function createSignedToken(purpose: string, subject: string): string {
	const encoded = Buffer.from(subject, "utf8").toString("base64url");
	return `${encoded}.${sign(purpose, subject)}`;
}

/**
 * Verifies a signed token and returns its subject.
 *
 * @param purpose - Expected namespace; tokens from another purpose are rejected.
 * @param token - Token from an email link.
 * @returns The subject, or null when the token is malformed or tampered with.
 */
export function verifySignedToken(
	purpose: string,
	token: string,
): string | null {
	const dot = token.lastIndexOf(".");
	if (dot <= 0 || dot === token.length - 1) return null;
	const encoded = token.slice(0, dot);
	const provided = token.slice(dot + 1);

	let subject: string;
	try {
		subject = Buffer.from(encoded, "base64url").toString("utf8");
	} catch {
		return null;
	}
	if (!subject) return null;

	const expected = sign(purpose, subject);
	const providedBuffer = Buffer.from(provided);
	const expectedBuffer = Buffer.from(expected);
	if (providedBuffer.length !== expectedBuffer.length) return null;
	return timingSafeEqual(providedBuffer, expectedBuffer) ? subject : null;
}

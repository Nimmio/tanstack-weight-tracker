import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "#/env";
import { disableReminder } from "./reminders.repo";

/**
 * Signs a user ID for use in an unsubscribe link.
 *
 * @param userId - The user's ID.
 * @returns An opaque URL-safe token.
 */
function signUserId(userId: string): string {
	return createHmac("sha256", env.BETTER_AUTH_SECRET)
		.update(`reminder-unsubscribe:${userId}`)
		.digest("base64url");
}

/**
 * Creates a signed unsubscribe token for a user's reminder emails.
 *
 * @param userId - The user's ID.
 * @returns A token that can be placed in the unsubscribe URL.
 */
export function createUnsubscribeToken(userId: string): string {
	const encoded = Buffer.from(userId, "utf8").toString("base64url");
	return `${encoded}.${signUserId(userId)}`;
}

/**
 * Verifies an unsubscribe token and returns the user ID it belongs to.
 *
 * @param token - The token from the email link.
 * @returns The user ID, or null when the token is invalid or tampered with.
 */
export function verifyUnsubscribeToken(token: string): string | null {
	const dot = token.lastIndexOf(".");
	if (dot <= 0 || dot === token.length - 1) return null;
	const encoded = token.slice(0, dot);
	const provided = token.slice(dot + 1);

	let userId: string;
	try {
		userId = Buffer.from(encoded, "base64url").toString("utf8");
	} catch {
		return null;
	}
	if (!userId) return null;

	const expected = signUserId(userId);
	const providedBuffer = Buffer.from(provided);
	const expectedBuffer = Buffer.from(expected);
	if (providedBuffer.length !== expectedBuffer.length) return null;
	return timingSafeEqual(providedBuffer, expectedBuffer) ? userId : null;
}

function htmlResponse(message: string, status: number): Response {
	return new Response(
		`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Weight Tracker</title></head><body style="font-family:system-ui,sans-serif;max-width:28rem;margin:3rem auto;padding:0 1rem;line-height:1.5"><p>${message}</p><p><a href="/">Open Weight Tracker</a></p></body></html>`,
		{
			status,
			headers: { "Content-Type": "text/html; charset=utf-8" },
		},
	);
}

/**
 * Handles the email unsubscribe link: verifies the signed token and turns off
 * reminders for that user.
 *
 * @param request - The GET request with a `token` query parameter.
 * @returns An HTML response for the browser.
 */
export async function handleReminderUnsubscribe(
	request: Request,
): Promise<Response> {
	const token = new URL(request.url).searchParams.get("token");
	const userId = token ? verifyUnsubscribeToken(token) : null;
	if (!userId) {
		return htmlResponse(
			"This unsubscribe link is invalid or has expired.",
			400,
		);
	}

	const disabled = await disableReminder(userId);
	if (!disabled) {
		return htmlResponse(
			"This unsubscribe link is invalid or has expired.",
			404,
		);
	}

	return htmlResponse(
		"Reminders are off. You will not receive more reminder emails.",
		200,
	);
}

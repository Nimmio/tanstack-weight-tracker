import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "#/db";
import { env } from "#/env";

/**
 * Signs a user ID for a weekly-summary unsubscribe link.
 *
 * @param userId - The user's ID.
 * @returns The base64url HMAC signature.
 */
function signUserId(userId: string): string {
	return createHmac("sha256", env.BETTER_AUTH_SECRET)
		.update(`weekly-summary-unsubscribe:${userId}`)
		.digest("base64url");
}

/**
 * Creates a signed token for the weekly-summary unsubscribe link.
 *
 * @param userId - The user's ID.
 * @returns A URL-safe token.
 */
export function createWeeklySummaryUnsubscribeToken(userId: string): string {
	const encoded = Buffer.from(userId, "utf8").toString("base64url");
	return `${encoded}.${signUserId(userId)}`;
}

/**
 * Verifies a weekly-summary unsubscribe token.
 *
 * @param token - Token from the email link.
 * @returns The user ID, or null when invalid.
 */
export function verifyWeeklySummaryUnsubscribeToken(
	token: string,
): string | null {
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
	const a = Buffer.from(provided);
	const b = Buffer.from(expected);
	if (a.length !== b.length) return null;
	return timingSafeEqual(a, b) ? userId : null;
}

function htmlResponse(message: string, status: number): Response {
	return new Response(
		`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Weight Tracker</title></head><body style="font-family:system-ui,sans-serif;max-width:28rem;margin:3rem auto;padding:0 1rem;line-height:1.5"><p>${message}</p><p><a href="/">Open Weight Tracker</a></p></body></html>`,
		{ status, headers: { "Content-Type": "text/html; charset=utf-8" } },
	);
}

/**
 * Handles the weekly-summary unsubscribe link.
 *
 * @param request - GET request with a `token` query parameter.
 * @returns An HTML response.
 */
export async function handleWeeklySummaryUnsubscribe(
	request: Request,
): Promise<Response> {
	const token = new URL(request.url).searchParams.get("token");
	const userId = token ? verifyWeeklySummaryUnsubscribeToken(token) : null;
	if (!userId) {
		return htmlResponse(
			"This unsubscribe link is invalid or has expired.",
			400,
		);
	}
	const result = await prisma.userSettings.updateMany({
		where: { userId },
		data: { weeklySummary: false },
	});
	if (result.count !== 1) {
		return htmlResponse(
			"This unsubscribe link is invalid or has expired.",
			404,
		);
	}
	return htmlResponse(
		"Weekly summary emails are off. You will not receive more weekly summaries.",
		200,
	);
}

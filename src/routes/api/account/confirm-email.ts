import { createFileRoute } from "@tanstack/react-router";
import { confirmEmailChange } from "#/features/auth/server/account.service";

function htmlResponse(message: string, status: number): Response {
	return new Response(
		`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Weight Tracker</title></head><body style="font-family:system-ui,sans-serif;max-width:28rem;margin:3rem auto;padding:0 1rem;line-height:1.5"><p>${message}</p><p><a href="/">Open Weight Tracker</a></p></body></html>`,
		{ status, headers: { "Content-Type": "text/html; charset=utf-8" } },
	);
}

/**
 * Confirms a pending email-address change from the emailed link.
 *
 * @param request - GET request with the `token` query parameter.
 * @returns An HTML confirmation page.
 */
async function handleConfirmEmail(request: Request): Promise<Response> {
	const token = new URL(request.url).searchParams.get("token");
	if (!token) {
		return htmlResponse(
			"This confirmation link is invalid or has expired.",
			400,
		);
	}
	const result = await confirmEmailChange(token);
	if (result === "confirmed") {
		return htmlResponse(
			"Your email address has been updated. You can close this page.",
			200,
		);
	}
	if (result === "email_taken") {
		return htmlResponse("That email address is already in use.", 409);
	}
	return htmlResponse("This confirmation link is invalid or has expired.", 400);
}

export const Route = createFileRoute("/api/account/confirm-email")({
	server: {
		handlers: {
			GET: ({ request }) => handleConfirmEmail(request),
		},
	},
});

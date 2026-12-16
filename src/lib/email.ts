import { env } from "../env";

type EmailMessage = {
	to: string;
	subject: string;
	text: string;
};

/**
 * Returns true when an outbound email provider is configured. No provider is
 * implemented yet; this stays false until one is added, so the UI can tell
 * users to ask an administrator for a reset link.
 *
 * @returns False until an email provider is wired up.
 */
export function isEmailConfigured(): boolean {
	return false;
}

/**
 * Sends an email. There is no provider configured yet, so development and test
 * runs print a delivery hint to the server console. Token links are bearer
 * credentials and are never written to the log; use `npm run user:reset-link`
 * on the host to generate a password-reset link.
 *
 * @param message - The recipient, subject, and plain-text body.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
	if (process.env.NODE_ENV === "production" && !env.EMAIL_DEBUG_LOG) {
		console.error(
			"[email] No email provider is configured; message was not sent",
		);
		return;
	}

	console.info(
		`[email] To: ${message.to} — ${message.subject} (body redacted; no token URLs are logged)`,
	);
}

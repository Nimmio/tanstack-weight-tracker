import { env } from "../env";

type EmailMessage = {
	to: string;
	subject: string;
	text: string;
};

/**
 * Sends an email. There is no provider configured yet, so development and test
 * runs print the message (including links) to the server console. Production
 * refuses to pretend an email was sent and logs that a provider is missing,
 * unless EMAIL_DEBUG_LOG is enabled for a private self-hosted install.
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
		`[email] To: ${message.to}\nSubject: ${message.subject}\n\n${message.text}`,
	);
}

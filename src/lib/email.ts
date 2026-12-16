import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../env";

type EmailMessage = {
	to: string;
	subject: string;
	text: string;
};

/** Raised when the SMTP provider rejects or fails to deliver a message. */
export class EmailDeliveryError extends Error {
	/**
	 * @param code - Sanitized provider error code, when available.
	 */
	constructor(readonly code?: string) {
		super("Email delivery failed");
		this.name = "EmailDeliveryError";
	}
}

let cachedTransport: { smtpUrl: string; transporter: Transporter } | undefined;

/**
 * Returns true when outbound email is enabled in the environment and an SMTP
 * provider and sender address are configured. Email-dependent screens use this
 * to either offer email features or explain that email is off.
 *
 * @returns True when EMAIL_ENABLED, SMTP_URL, and EMAIL_FROM are all enabled.
 */
export function isEmailConfigured(): boolean {
	return Boolean(env.EMAIL_ENABLED && env.SMTP_URL && env.EMAIL_FROM);
}

/**
 * Extracts a short, safe provider error code without borrowing the original
 * error message, which could echo message content or reset tokens.
 *
 * @param error - Error thrown by the mail transport.
 * @returns A sanitized code, or undefined when none is suitable.
 */
function providerErrorCode(error: unknown): string | undefined {
	if (typeof error !== "object" || error === null || !("code" in error)) {
		return undefined;
	}
	const code = String(error.code);
	return /^[A-Za-z0-9_.-]{1,64}$/.test(code) ? code : undefined;
}

/**
 * Builds the nodemailer transport lazily so unconfigured installs never create
 * a connection pool or read SMTP settings until a message is actually sent.
 *
 * @returns The cached transport for the current SMTP_URL.
 */
function getTransport(): Transporter {
	const smtpUrl = env.SMTP_URL;
	if (!smtpUrl) {
		throw new EmailDeliveryError("SMTP_NOT_CONFIGURED");
	}
	if (!cachedTransport || cachedTransport.smtpUrl !== smtpUrl) {
		cachedTransport = {
			smtpUrl,
			transporter: nodemailer.createTransport(smtpUrl),
		};
	}
	return cachedTransport.transporter;
}

/**
 * Sends a plain-text email through SMTP when configured. Without configuration
 * development runs print a redacted delivery hint and production logs an error;
 * token links and message bodies are never written to the log.
 *
 * @param message - The recipient, subject, and plain-text body.
 * @throws {EmailDeliveryError} When the SMTP provider fails to accept the message.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
	if (!isEmailConfigured()) {
		if (process.env.NODE_ENV === "production" && !env.EMAIL_DEBUG_LOG) {
			console.error(
				"[email] No email provider is configured; message was not sent",
			);
			return;
		}

		console.info(
			`[email] To: ${message.to} — ${message.subject} (body redacted; no token URLs are logged)`,
		);
		return;
	}

	try {
		await getTransport().sendMail({
			from: env.EMAIL_FROM,
			to: message.to,
			subject: message.subject,
			text: message.text,
		});
	} catch (error) {
		throw new EmailDeliveryError(providerErrorCode(error));
	}
}

import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../env";
import { cookieName, locales } from "../paraglide/runtime";

/** Locales supported by the email templates, derived from the Paraglide project. */
export type EmailLocale = (typeof locales)[number];

/** A plain-text email message, with optional SMTP headers. */
type EmailMessage = {
	to: string;
	subject: string;
	text: string;
	headers?: Record<string, string>;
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
 * Derives the recipient's language from request hints. The app stores no
 * locale in the database, so we look at the Paraglide cookie, a localized
 * referer path (`/de/...`), and finally the browser's Accept-Language header.
 *
 * @param request - Incoming request that triggered the email, when available.
 * @returns A supported locale, defaulting to English.
 */
export function emailLocaleFromRequest(request?: Request): EmailLocale {
	if (!request) return "en";
	try {
		const path = new URL(request.url).pathname;
		if (path === "/de" || path.startsWith("/de/")) return "de";
	} catch {
		// Ignore malformed request URLs and fall through to header hints.
	}
	if (emailLocaleFromHeaders(request.headers) === "de") return "de";
	return "en";
}

/**
 * Escapes a string for literal use in a regular expression.
 *
 * @param value - The literal text.
 * @returns The escaped pattern.
 */
function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const LOCALE_COOKIE_PATTERN = new RegExp(
	`(?:^|;\\s*)${escapeRegExp(cookieName)}=(${locales.map(escapeRegExp).join("|")})(?:;|$)`,
);

/**
 * Reads the Paraglide locale cookie when it names a supported locale.
 *
 * @param headers - Request or forwarded headers, when available.
 * @returns The cookie's locale, or null when absent or unsupported.
 */
export function emailLocaleFromCookie(headers?: Headers): EmailLocale | null {
	if (!headers) return null;
	const cookie = headers.get("cookie") ?? "";
	const match = LOCALE_COOKIE_PATTERN.exec(cookie);
	const value = match?.[1];
	return value !== undefined && (locales as readonly string[]).includes(value)
		? (value as EmailLocale)
		: null;
}

/**
 * Derives a supported email locale from headers alone.
 *
 * @param headers - Request or forwarded headers, when available.
 * @returns A supported locale, defaulting to English.
 */
export function emailLocaleFromHeaders(headers?: Headers): EmailLocale {
	if (!headers) return "en";
	const cookieLocale = emailLocaleFromCookie(headers);
	if (cookieLocale) return cookieLocale;
	const referer = headers.get("referer");
	if (referer) {
		try {
			const path = new URL(referer).pathname;
			if (path === "/de" || path.startsWith("/de/")) return "de";
		} catch {
			// Ignore malformed referer URLs.
		}
	}
	const acceptLanguage = headers.get("accept-language")?.toLowerCase() ?? "";
	return acceptLanguage.startsWith("de") ? "de" : "en";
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
 * @param message - The recipient, subject, body, and optional headers.
 * @throws {EmailDeliveryError} When the SMTP provider fails to accept the message.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
	if (!isEmailConfigured()) {
		if (env.NODE_ENV === "production" && !env.EMAIL_DEBUG_LOG) {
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

	const mail: {
		from: string | undefined;
		to: string;
		subject: string;
		text: string;
		headers?: Record<string, string>;
	} = {
		from: env.EMAIL_FROM,
		to: message.to,
		subject: message.subject,
		text: message.text,
	};
	if (message.headers) {
		mail.headers = message.headers;
	}

	try {
		await getTransport().sendMail(mail);
	} catch (error) {
		throw new EmailDeliveryError(providerErrorCode(error));
	}
}

import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

/**
 * Runtime environment values available to the app. On the server we merge
 * `process.env` (used by scripts and Prisma) with Vite's `import.meta.env`.
 */
function getRuntimeEnv(): Record<string, string | boolean | undefined> {
	return {
		...(typeof process !== "undefined" ? process.env : {}),
		...import.meta.env,
	};
}

/**
 * Builds a validated environment object.
 *
 * @param runtimeEnv - Raw environment values, usually `process.env` or a test fixture.
 * @returns The parsed, typed environment.
 * @throws If a required variable is missing or has an invalid value.
 */
export function createAppEnv(
	runtimeEnv: Record<string, string | boolean | undefined> = getRuntimeEnv(),
	isServer: boolean = typeof window === "undefined",
) {
	return createEnv({
		isServer,
		server: {
			/**
			 * Runtime mode. Optional so tests can build minimal environments;
			 * production guards only trigger on the literal "production" value.
			 */
			NODE_ENV: z.enum(["development", "test", "production"]).optional(),
			SERVER_URL: z.url().optional(),
			DATABASE_URL: z.string().min(1),
			BETTER_AUTH_URL: z.url(),
			BETTER_AUTH_SECRET: z
				.string()
				.min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
			/**
			 * Browser-facing S3 endpoint. Presigned URLs are signed for this host
			 * and the build bakes it into the Content-Security-Policy.
			 */
			S3_ENDPOINT: z.url(),
			/**
			 * Optional endpoint for server-side S3 commands (list, get, head,
			 * put, copy, delete). Defaults to S3_ENDPOINT. Set it when pods reach
			 * Garage on an in-cluster URL that browsers cannot resolve.
			 */
			S3_INTERNAL_ENDPOINT: z.url().optional(),
			S3_REGION: z.string().min(1),
			S3_BUCKET: z.string().min(1),
			S3_ACCESS_KEY: z.string().min(1),
			S3_SECRET_KEY: z.string().min(1),
			S3_FORCE_PATH_STYLE: z
				.enum(["true", "false"])
				.default("true")
				.transform((value) => value === "true"),
			/**
			 * Self-hosting escape hatch. Allows a production build to run behind
			 * plain HTTP (for example on a home LAN or a Tailscale IP). Only set
			 * this when the app is not reachable from the public internet.
			 */
			ALLOW_INSECURE_HTTP: z
				.enum(["true", "false"])
				.default("false")
				.transform((value) => value === "true"),
			/**
			 * Master switch for outbound email features. When false (the default),
			 * no email is sent and email-dependent features explain that email is off.
			 */
			EMAIL_ENABLED: z
				.enum(["true", "false"])
				.default("false")
				.transform((value) => value === "true"),
			/**
			 * Require email verification before sign-in. Only takes effect when
			 * EMAIL_ENABLED is true; email-disabled installs sign in immediately.
			 */
			REQUIRE_EMAIL_VERIFICATION: z
				.enum(["true", "false"])
				.default("true")
				.transform((value) => value === "true"),
			/**
			 * Print email delivery hints to the server log. Reset and verification
			 * links are always redacted; use `npm run user:reset-link` on the host.
			 */
			EMAIL_DEBUG_LOG: z
				.enum(["true", "false"])
				.default("false")
				.transform((value) => value === "true"),
			/**
			 * Allow new accounts to be created. Turn this off after creating the
			 * accounts for a single-user or family install.
			 */
			ALLOW_SIGNUP: z
				.enum(["true", "false"])
				.default("true")
				.transform((value) => value === "true"),
			/**
			 * The proxy header that carries the real client IP. Leave unset unless
			 * a reverse proxy you control overwrites it on every request.
			 */
			TRUSTED_PROXY_HEADER: z
				.string()
				.regex(/^[A-Za-z0-9-]+$/, "TRUSTED_PROXY_HEADER is not a header name")
				.optional(),
			/**
			 * Extra browser origins allowed to call Better Auth, as a comma
			 * separated list. Each entry must be a bare origin (no wildcards).
			 */
			TRUSTED_ORIGINS: z
				.string()
				.optional()
				.refine(
					(value) =>
						!value ||
						value
							.split(",")
							.map((origin) => origin.trim())
							.filter(Boolean)
							.every((origin) => {
								if (origin.includes("*")) return false;
								try {
									return new URL(origin).origin === origin;
								} catch {
									return false;
								}
							}),
					"TRUSTED_ORIGINS must be comma-separated origins without wildcards",
				),
			/**
			 * Skip the outbound HaveIBeenPwned password check. Useful for an
			 * offline install that does not want to send hash prefixes anywhere.
			 */
			DISABLE_PWNED_CHECK: z
				.enum(["true", "false"])
				.default("false")
				.transform((value) => value === "true"),
			/**
			 * Optional SMTP connection URL, for example
			 * `smtp://user:pass@smtp.example.com:587` or
			 * `smtps://user:pass@smtp.example.com:465`. Requires EMAIL_FROM.
			 */
			SMTP_URL: z
				.string()
				.min(1)
				.refine((value) => {
					try {
						const protocol = new URL(value).protocol;
						return protocol === "smtp:" || protocol === "smtps:";
					} catch {
						return false;
					}
				}, "SMTP_URL must be an smtp:// or smtps:// URL")
				.optional(),
			/**
			 * Shared secret for the reminder cron endpoint, sent as the
			 * `x-cron-secret` header. Unset disables the endpoint.
			 */
			CRON_SECRET: z
				.string()
				.min(32, "CRON_SECRET must be at least 32 characters")
				.optional(),
			/** Sender address for outbound mail, for example `noreply@example.com`. */
			EMAIL_FROM: z
				.string()
				.trim()
				.min(1)
				.refine((value) => {
					const match = /^.+<([^<>]+)>$/.exec(value);
					const address = (match ? match[1] : value).trim();
					return z.email().safeParse(address).success;
				}, "EMAIL_FROM must be an email address")
				.optional(),
		},

		/**
		 * The prefix that client-side variables must have. This is enforced both at
		 * a type-level and at runtime.
		 */
		clientPrefix: "VITE_",

		client: {
			VITE_APP_TITLE: z.string().min(1).optional(),
		},

		runtimeEnv,
		emptyStringAsUndefined: true,
		createFinalSchema: (shape, isServer) => {
			const schema = z.object(shape);
			if (!isServer) return schema;
			return schema.superRefine((values, ctx) => {
				if (values.EMAIL_ENABLED && !values.SMTP_URL) {
					ctx.addIssue({
						code: "custom",
						path: ["SMTP_URL"],
						message: "SMTP_URL is required when EMAIL_ENABLED is true",
					});
				}
				if (values.SMTP_URL && !values.EMAIL_FROM) {
					ctx.addIssue({
						code: "custom",
						path: ["EMAIL_FROM"],
						message: "EMAIL_FROM is required when SMTP_URL is set",
					});
				}
				if (values.EMAIL_ENABLED && !values.EMAIL_FROM) {
					ctx.addIssue({
						code: "custom",
						path: ["EMAIL_FROM"],
						message: "EMAIL_FROM is required when EMAIL_ENABLED is true",
					});
				}
			});
		},
	});
}

export const env = createAppEnv();

const FORBIDDEN_PROD_VALUES = [
	// Kept because old installs may still carry these credentials.
	"minioadmin",
	// Default credentials from the development Garage container.
	"GKa81523fa261a7a96ebd036ea",
	"a413b640ece84bfadcebc69aae9e81a2ef21de68d5b20e87a70241f782528782",
	"postgres",
	"changeme",
	"secret",
];

const FORBIDDEN_AUTH_SECRETS = [
	"changeme",
	"change-me",
	"your-secret",
	"secret",
	"dev-secret",
	"ci-test-secret",
	"a".repeat(32),
];

/**
 * Counts the distinct characters in a value. A short alphabet is a cheap proxy
 * for a low-entropy secret such as `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`.
 *
 * @param value - The candidate secret.
 * @returns Number of distinct characters.
 */
export function distinctCharacters(value: string): number {
	return new Set(value).size;
}

/**
 * Throws when a production secret is a known placeholder or has too small an
 * alphabet to be safe.
 *
 * @param value - The secret to inspect.
 * @param name - Variable name used in the error message.
 */
function assertStrongSecret(value: string, name: string): void {
	const lower = value.toLowerCase();
	if (
		FORBIDDEN_AUTH_SECRETS.some((forbidden) => lower.includes(forbidden)) ||
		distinctCharacters(value) < 10
	) {
		throw new Error(
			`Refusing to start: ${name} looks weak (use a high-entropy value, e.g. openssl rand -base64 32)`,
		);
	}
}

/**
 * Returns true when a hostname is a loopback, private LAN, or CGNAT address.
 *
 * @param hostname - Hostname from a URL.
 * @returns True for addresses that are not routed on the public internet.
 */
export function isPrivateHostname(hostname: string): boolean {
	const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
	if (host === "localhost" || host === "::1" || host.endsWith(".local")) {
		return true;
	}
	if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) {
		return true;
	}
	const match = /^172\.(\d{1,3})\./.exec(host);
	if (match && Number(match[1]) >= 16 && Number(match[1]) <= 31) {
		return true;
	}
	const cgnat = /^100\.(\d{1,3})\./.exec(host);
	if (cgnat && Number(cgnat[1]) >= 64 && Number(cgnat[1]) <= 127) {
		return true;
	}
	return /^(fc|fd)[0-9a-f]{2}:/i.test(host);
}

/**
 * Warns when plain HTTP is explicitly allowed for a non-private host.
 *
 * @param values - Parsed environment values.
 */
export function warnInsecureHttp(values: {
	ALLOW_INSECURE_HTTP?: boolean;
	BETTER_AUTH_URL: string;
	S3_ENDPOINT: string;
}): void {
	if (!values.ALLOW_INSECURE_HTTP) return;
	for (const rawUrl of [values.BETTER_AUTH_URL, values.S3_ENDPOINT]) {
		try {
			const url = new URL(rawUrl);
			if (url.protocol !== "http:") continue;
			if (!isPrivateHostname(url.hostname)) {
				console.warn(
					`[security] ALLOW_INSECURE_HTTP=true but ${url.origin} is not a private or loopback address. Session cookies and presigned photo URLs travel in clear text.`,
				);
			}
		} catch {
			// URL validation happens during environment parsing.
		}
	}
}

/**
 * Throws when production is configured with default or insecure values.
 *
 * @param values - Parsed environment values.
 * @param nodeEnv - The current NODE_ENV.
 * @throws Error describing the first insecure setting.
 */
export function assertProductionEnv(
	values: {
		S3_ACCESS_KEY: string;
		S3_SECRET_KEY: string;
		DATABASE_URL: string;
		BETTER_AUTH_URL: string;
		BETTER_AUTH_SECRET: string;
		S3_ENDPOINT: string;
		S3_INTERNAL_ENDPOINT?: string;
		ALLOW_INSECURE_HTTP?: boolean;
	},
	nodeEnv: string | undefined,
): void {
	if (nodeEnv !== "production") return;
	if (
		FORBIDDEN_PROD_VALUES.includes(values.S3_ACCESS_KEY) ||
		FORBIDDEN_PROD_VALUES.includes(values.S3_SECRET_KEY)
	) {
		throw new Error("Refusing to start: default S3 credentials in production");
	}
	if (values.S3_SECRET_KEY.length < 24) {
		throw new Error(
			"Refusing to start: S3_SECRET_KEY must be at least 24 characters in production",
		);
	}
	assertStrongSecret(values.BETTER_AUTH_SECRET, "BETTER_AUTH_SECRET");
	if (
		/\/\/postgres:postgres@/.test(values.DATABASE_URL) ||
		/:\/\/[^/@:]+:@/.test(values.DATABASE_URL)
	) {
		throw new Error(
			"Refusing to start: default or empty database credentials in production",
		);
	}
	// Only browser-facing URLs must be https. S3_INTERNAL_ENDPOINT is reached
	// over the private cluster network and is commonly plain http.
	if (
		!values.ALLOW_INSECURE_HTTP &&
		(!values.BETTER_AUTH_URL.startsWith("https://") ||
			!values.S3_ENDPOINT.startsWith("https://"))
	) {
		throw new Error(
			"Refusing to start: BETTER_AUTH_URL and S3_ENDPOINT must use https in production (set ALLOW_INSECURE_HTTP=true for a private LAN install)",
		);
	}
	warnInsecureHttp(values);
}

if (typeof window === "undefined") {
	assertProductionEnv(env, process.env.NODE_ENV);
}

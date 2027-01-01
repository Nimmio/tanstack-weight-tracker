import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

/**
 * Runtime environment values available to the app. On the server we merge
 * `process.env` (used by scripts and Prisma) with Vite's `import.meta.env`.
 *
 * Finding (not changed): `import.meta.env` is spread last, so a same-named
 * key defined there overrides the `process.env` value.
 */
function getRuntimeEnv(): Record<string, string | boolean | undefined> {
	return {
		...(typeof process !== "undefined" ? process.env : {}),
		...import.meta.env,
	};
}

/** Zod shape of all server-side environment variables. */
export const serverEnvShape = {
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
	 *
	 * Finding (not changed): because the CSP is generated at build time,
	 * changing S3_ENDPOINT at runtime without rebuilding can leave the CSP
	 * and the effective endpoint out of sync.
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
} as const;

/** Zod shape of all client-exposed environment variables. */
export const clientEnvShape = {
	VITE_APP_TITLE: z.string().min(1).optional(),
} as const;

export type ServerEnv = z.infer<z.ZodObject<typeof serverEnvShape>>;
export type ClientEnv = z.infer<z.ZodObject<typeof clientEnvShape>>;

/**
 * Combines the server and client shapes and adds cross-field email checks on
 * the server only.
 *
 * @param shape - The merged server and client shape from `createEnv`.
 * @param isServer - Whether the current runtime is the server.
 * @returns The refined schema.
 */
export function createFinalSchema(
	shape: typeof serverEnvShape & typeof clientEnvShape,
	isServer: boolean,
) {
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
}

/**
 * Builds a validated environment object.
 *
 * @param runtimeEnv - Raw environment values, usually `process.env` or a test fixture.
 * @param isServer - Whether to parse as the server runtime.
 * @returns The parsed, typed environment.
 * @throws If a required variable is missing or has an invalid value.
 */
export function createAppEnv(
	runtimeEnv: Record<string, string | boolean | undefined> = getRuntimeEnv(),
	isServer: boolean = typeof window === "undefined",
) {
	return createEnv({
		isServer,
		server: serverEnvShape,
		/**
		 * The prefix that client-side variables must have. This is enforced both at
		 * a type-level and at runtime.
		 */
		clientPrefix: "VITE_",
		client: clientEnvShape,
		runtimeEnv,
		emptyStringAsUndefined: true,
		createFinalSchema,
	});
}

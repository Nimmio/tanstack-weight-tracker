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
			SERVER_URL: z.url().optional(),
			DATABASE_URL: z.string().min(1),
			BETTER_AUTH_URL: z.url(),
			BETTER_AUTH_SECRET: z
				.string()
				.min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
			S3_ENDPOINT: z.url(),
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
			 * Email verification is required by default. A single-user, self-hosted
			 * install without a mail provider can turn it off.
			 */
			REQUIRE_EMAIL_VERIFICATION: z
				.enum(["true", "false"])
				.default("true")
				.transform((value) => value === "true"),
			/**
			 * Print verification and password-reset links to the server log even
			 * when NODE_ENV is production. Only use on a private, self-hosted box.
			 */
			EMAIL_DEBUG_LOG: z
				.enum(["true", "false"])
				.default("false")
				.transform((value) => value === "true"),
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
		S3_ENDPOINT: string;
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
	if (/\/\/postgres:postgres@/.test(values.DATABASE_URL)) {
		throw new Error(
			"Refusing to start: default database credentials in production",
		);
	}
	if (
		!values.ALLOW_INSECURE_HTTP &&
		(!values.BETTER_AUTH_URL.startsWith("https://") ||
			!values.S3_ENDPOINT.startsWith("https://"))
	) {
		throw new Error(
			"Refusing to start: BETTER_AUTH_URL and S3_ENDPOINT must use https in production (set ALLOW_INSECURE_HTTP=true for a private LAN install)",
		);
	}
}

if (typeof window === "undefined") {
	assertProductionEnv(env, process.env.NODE_ENV);
}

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
			BETTER_AUTH_SECRET: z.string().min(1),
			S3_ENDPOINT: z.url(),
			S3_REGION: z.string().min(1),
			S3_BUCKET: z.string().min(1),
			S3_ACCESS_KEY: z.string().min(1),
			S3_SECRET_KEY: z.string().min(1),
			S3_FORCE_PATH_STYLE: z
				.enum(["true", "false"])
				.default("true")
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

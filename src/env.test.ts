import { describe, expect, it } from "vitest";
import { createAppEnv } from "#/env";

const validEnv = {
	DATABASE_URL: "postgresql://postgres:postgres@localhost:5433/weight_tracker",
	BETTER_AUTH_URL: "http://localhost:3000",
	BETTER_AUTH_SECRET: "a-test-secret",
	S3_ENDPOINT: "http://localhost:9000",
	S3_REGION: "us-east-1",
	S3_BUCKET: "weight-tracker-photos",
	S3_ACCESS_KEY: "minioadmin",
	S3_SECRET_KEY: "minioadmin",
	S3_FORCE_PATH_STYLE: "true",
};

describe("env", () => {
	it("parses a valid environment and coerces path-style S3", () => {
		const env = createAppEnv(validEnv, true);

		expect(env.DATABASE_URL).toBe(validEnv.DATABASE_URL);
		expect(env.S3_FORCE_PATH_STYLE).toBe(true);
	});

	it("fails when a required variable is missing", () => {
		expect(() =>
			createAppEnv({ ...validEnv, DATABASE_URL: undefined }, true),
		).toThrow("Invalid environment variables");
	});

	it("fails when an endpoint is not a URL", () => {
		expect(() =>
			createAppEnv({ ...validEnv, S3_ENDPOINT: "not-a-url" }, true),
		).toThrow("Invalid environment variables");
	});

	it("fails when S3_FORCE_PATH_STYLE is not a boolean string", () => {
		expect(() =>
			createAppEnv({ ...validEnv, S3_FORCE_PATH_STYLE: "yes" }, true),
		).toThrow("Invalid environment variables");
	});
});

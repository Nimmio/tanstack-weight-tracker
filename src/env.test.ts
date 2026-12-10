import { describe, expect, it } from "vitest";
import { assertProductionEnv, createAppEnv } from "#/env";

const validEnv = {
	DATABASE_URL: "postgresql://postgres:postgres@localhost:5433/weight_tracker",
	BETTER_AUTH_URL: "http://localhost:3000",
	BETTER_AUTH_SECRET: "a-test-secret-that-is-at-least-32-chars",
	S3_ENDPOINT: "http://localhost:3900",
	S3_REGION: "garage",
	S3_BUCKET: "weight-tracker-photos",
	S3_ACCESS_KEY: "test-access-key",
	S3_SECRET_KEY: "test-secret-key",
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

	it("rejects a secret shorter than 32 characters", () => {
		expect(() =>
			createAppEnv({ ...validEnv, BETTER_AUTH_SECRET: "x".repeat(31) }, true),
		).toThrow("Invalid environment variables");
	});
});

describe("assertProductionEnv", () => {
	it("rejects default Garage credentials in production", () => {
		expect(() =>
			assertProductionEnv(
				{
					...validEnv,
					S3_ACCESS_KEY: "GKa81523fa261a7a96ebd036ea",
					S3_SECRET_KEY:
						"a413b640ece84bfadcebc69aae9e81a2ef21de68d5b20e87a70241f782528782",
				},
				"production",
			),
		).toThrow("default S3 credentials");
	});

	it("still rejects legacy MinIO credentials in production", () => {
		expect(() =>
			assertProductionEnv(
				{
					...validEnv,
					S3_ACCESS_KEY: "minioadmin",
					S3_SECRET_KEY: "minioadmin",
				},
				"production",
			),
		).toThrow("default S3 credentials");
	});

	it("rejects non-https URLs in production", () => {
		expect(() =>
			assertProductionEnv(
				{
					...validEnv,
					BETTER_AUTH_URL: "https://weight-tracker.example.com",
					S3_ENDPOINT: "http://localhost:9000",
					S3_ACCESS_KEY: "production-access-key",
					S3_SECRET_KEY: "production-secret-key",
					DATABASE_URL:
						"postgresql://weight_app:strong-password@db.example.com/weight_tracker",
				},
				"production",
			),
		).toThrow("must use https");
	});

	it("rejects default database credentials in production", () => {
		expect(() =>
			assertProductionEnv(
				{
					...validEnv,
					BETTER_AUTH_URL: "https://weight-tracker.example.com",
					S3_ENDPOINT: "https://s3.example.com",
					S3_ACCESS_KEY: "production-access-key",
					S3_SECRET_KEY: "production-secret-key",
				},
				"production",
			),
		).toThrow("default database credentials");
	});

	it("allows development defaults", () => {
		expect(() => assertProductionEnv(validEnv, "development")).not.toThrow();
	});
});

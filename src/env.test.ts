import { describe, expect, it } from "vitest";
import { assertProductionEnv, createAppEnv, isPrivateHostname } from "#/env";

const validEnv = {
	DATABASE_URL: "postgresql://postgres:postgres@localhost:5433/weight_tracker",
	BETTER_AUTH_URL: "http://localhost:3000",
	BETTER_AUTH_SECRET: "lK3vQ9mT7pR2xN8sW4yB6cD1fH5jA0zE",
	S3_ENDPOINT: "http://localhost:3900",
	S3_REGION: "garage",
	S3_BUCKET: "weight-tracker-photos",
	S3_ACCESS_KEY: "test-access-key",
	S3_SECRET_KEY: "test-secret-key-that-is-long-enough",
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

	it("accepts an optional S3_INTERNAL_ENDPOINT URL and rejects a non-URL", () => {
		const env = createAppEnv(
			{
				...validEnv,
				S3_INTERNAL_ENDPOINT: "http://garage.garage.svc:3900",
			},
			true,
		);

		expect(env.S3_INTERNAL_ENDPOINT).toBe("http://garage.garage.svc:3900");
		expect(createAppEnv(validEnv, true).S3_INTERNAL_ENDPOINT).toBeUndefined();
		expect(() =>
			createAppEnv({ ...validEnv, S3_INTERNAL_ENDPOINT: "not-a-url" }, true),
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

	it("parses a trusted origin list", () => {
		const env = createAppEnv(
			{
				...validEnv,
				TRUSTED_ORIGINS: "https://a.example.com,https://b.example.com",
			},
			true,
		);

		expect(env.TRUSTED_ORIGINS).toBe(
			"https://a.example.com,https://b.example.com",
		);
	});

	it("rejects wildcard trusted origins", () => {
		expect(() =>
			createAppEnv({ ...validEnv, TRUSTED_ORIGINS: "*" }, true),
		).toThrow("Invalid environment variables");
	});

	it("defaults email delivery to disabled", () => {
		expect(createAppEnv(validEnv, true).EMAIL_ENABLED).toBe(false);
	});

	it("accepts SMTP settings when EMAIL_FROM is present", () => {
		const env = createAppEnv(
			{
				...validEnv,
				SMTP_URL: "smtps://user:pass@smtp.example.com:465",
				EMAIL_FROM: "Weight Tracker <noreply@example.com>",
			},
			true,
		);

		expect(env.SMTP_URL).toBe("smtps://user:pass@smtp.example.com:465");
		expect(env.EMAIL_FROM).toBe("Weight Tracker <noreply@example.com>");
	});

	it("accepts enabled email with SMTP settings", () => {
		const env = createAppEnv(
			{
				...validEnv,
				EMAIL_ENABLED: "true",
				SMTP_URL: "smtp://localhost:1025",
				EMAIL_FROM: "noreply@example.com",
			},
			true,
		);
		expect(env.EMAIL_ENABLED).toBe(true);
	});

	it("requires SMTP_URL and EMAIL_FROM when EMAIL_ENABLED is true", () => {
		expect(() =>
			createAppEnv({ ...validEnv, EMAIL_ENABLED: "true" }, true),
		).toThrow("Invalid environment variables");
		expect(() =>
			createAppEnv(
				{
					...validEnv,
					EMAIL_ENABLED: "true",
					SMTP_URL: "smtp://localhost:1025",
				},
				true,
			),
		).toThrow("Invalid environment variables");
	});

	it("requires EMAIL_FROM when SMTP_URL is set", () => {
		expect(() =>
			createAppEnv({ ...validEnv, SMTP_URL: "smtp://localhost:1025" }, true),
		).toThrow("Invalid environment variables");
	});

	it("rejects an unsupported SMTP_URL scheme", () => {
		expect(() =>
			createAppEnv(
				{
					...validEnv,
					SMTP_URL: "https://smtp.example.com",
					EMAIL_FROM: "noreply@example.com",
				},
				true,
			),
		).toThrow("Invalid environment variables");
	});

	it("rejects a malformed EMAIL_FROM address", () => {
		expect(() =>
			createAppEnv(
				{
					...validEnv,
					SMTP_URL: "smtp://localhost:1025",
					EMAIL_FROM: "not an address",
				},
				true,
			),
		).toThrow("Invalid environment variables");
	});

	it("accepts a long CRON_SECRET and rejects a short one", () => {
		const secret = "c".repeat(32);
		expect(
			createAppEnv({ ...validEnv, CRON_SECRET: secret }, true).CRON_SECRET,
		).toBe(secret);
		expect(() =>
			createAppEnv({ ...validEnv, CRON_SECRET: "too-short" }, true),
		).toThrow("Invalid environment variables");
	});
});

describe("isPrivateHostname", () => {
	it("accepts loopback, LAN, and CGNAT addresses", () => {
		expect(isPrivateHostname("localhost")).toBe(true);
		expect(isPrivateHostname("127.0.0.1")).toBe(true);
		expect(isPrivateHostname("192.168.1.50")).toBe(true);
		expect(isPrivateHostname("172.20.0.2")).toBe(true);
		expect(isPrivateHostname("100.101.102.103")).toBe(true);
		expect(isPrivateHostname("fd7a:115c:a1e0::1")).toBe(true);
	});

	it("rejects public addresses", () => {
		expect(isPrivateHostname("weight-tracker.example.com")).toBe(false);
		expect(isPrivateHostname("8.8.8.8")).toBe(false);
		expect(isPrivateHostname("172.32.0.1")).toBe(false);
		expect(isPrivateHostname("100.128.0.1")).toBe(false);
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

	const productionValues = {
		...validEnv,
		BETTER_AUTH_URL: "https://weight-tracker.example.com",
		S3_ENDPOINT: "https://s3.example.com",
		S3_ACCESS_KEY: "production-access-key",
		S3_SECRET_KEY: "production-secret-key-that-is-long-enough",
		DATABASE_URL:
			"postgresql://weight_app:strong-password@db.example.com/weight_tracker",
	};

	it("rejects non-https URLs in production", () => {
		expect(() =>
			assertProductionEnv(
				{ ...productionValues, S3_ENDPOINT: "http://localhost:3900" },
				"production",
			),
		).toThrow("must use https");
	});

	it("allows an http internal S3 endpoint in production", () => {
		expect(() =>
			assertProductionEnv(
				{
					...productionValues,
					S3_INTERNAL_ENDPOINT: "http://garage.garage.svc:3900",
				},
				"production",
			),
		).not.toThrow();
	});

	it("still rejects an http browser-facing S3 endpoint in production", () => {
		expect(() =>
			assertProductionEnv(
				{
					...productionValues,
					S3_ENDPOINT: "http://garage.garage.svc:3900",
					S3_INTERNAL_ENDPOINT: "http://garage.garage.svc:3900",
				},
				"production",
			),
		).toThrow("must use https");
	});

	it("rejects default database credentials in production", () => {
		expect(() =>
			assertProductionEnv(
				{
					...productionValues,
					DATABASE_URL:
						"postgresql://postgres:postgres@db.example.com/weight_tracker",
				},
				"production",
			),
		).toThrow("default or empty database credentials");
	});

	it("rejects an empty database password in production", () => {
		expect(() =>
			assertProductionEnv(
				{
					...productionValues,
					DATABASE_URL:
						"postgresql://weight_app:@db.example.com/weight_tracker",
				},
				"production",
			),
		).toThrow("default or empty database credentials");
	});

	it("rejects a low-entropy auth secret in production", () => {
		expect(() =>
			assertProductionEnv(
				{ ...productionValues, BETTER_AUTH_SECRET: "a".repeat(40) },
				"production",
			),
		).toThrow("BETTER_AUTH_SECRET looks weak");
	});

	it("rejects a known placeholder auth secret in production", () => {
		expect(() =>
			assertProductionEnv(
				{
					...productionValues,
					BETTER_AUTH_SECRET: "ci-test-secret-ci-test-secret-ci-test-secret",
				},
				"production",
			),
		).toThrow("BETTER_AUTH_SECRET looks weak");
	});

	it("rejects a short S3 secret in production", () => {
		expect(() =>
			assertProductionEnv(
				{ ...productionValues, S3_SECRET_KEY: "short-secret" },
				"production",
			),
		).toThrow("at least 24 characters");
	});

	it("allows development defaults", () => {
		expect(() => assertProductionEnv(validEnv, "development")).not.toThrow();
	});
});

// @vitest-environment node
import { runWithStartContext } from "@tanstack/start-storage-context";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "#/lib/errors";

const mocks = vi.hoisted(() => ({
	requireUser: vi.fn(),
	assertRateLimit: vi.fn(),
	confirmUploadForUser: vi.fn(),
	env: {
		NODE_ENV: "test",
		BETTER_AUTH_URL: "http://localhost:3000",
		BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-better-auth",
		S3_ENDPOINT: "http://localhost:3900",
		S3_INTERNAL_ENDPOINT: undefined,
		S3_REGION: "garage",
		S3_BUCKET: "weight-tracker-photos",
		S3_ACCESS_KEY: "test-access-key",
		S3_SECRET_KEY: "test-secret-key",
		S3_FORCE_PATH_STYLE: true,
		EMAIL_ENABLED: false,
		REQUIRE_EMAIL_VERIFICATION: false,
		EMAIL_DEBUG_LOG: false,
		ALLOW_SIGNUP: true,
		DISABLE_PWNED_CHECK: true,
		TRUSTED_PROXY_HEADER: undefined,
		TRUSTED_ORIGINS: undefined,
		SMTP_URL: undefined,
		EMAIL_FROM: undefined,
		CRON_SECRET: undefined,
		ALLOW_INSECURE_HTTP: false,
	},
}));

vi.mock("#/env", () => ({ env: mocks.env }));
vi.mock("#/lib/session.server", () => ({
	requireUser: mocks.requireUser,
}));
vi.mock("#/lib/limits", async (importOriginal) => {
	const actual = await importOriginal<typeof import("#/lib/limits")>();
	return {
		...actual,
		assertRateLimit: mocks.assertRateLimit,
	};
});
vi.mock("./photos.service", () => ({
	confirmUploadForUser: mocks.confirmUploadForUser,
	listPhotosForUser: vi.fn(),
	relinkPhotosForUser: vi.fn(),
	removePhotoForUser: vi.fn(),
	requestUploadForUser: vi.fn(),
	updatePhotoDateForUser: vi.fn(),
}));

import { confirmPhotoUpload } from "./photos";

/**
 * Invokes a server function inside a minimal Start storage context because
 * executeMiddleware reads the context even when called directly in a test.
 *
 * @param data - Validated confirmation payload.
 * @returns The handler result.
 */
function callConfirmPhotoUpload(data: unknown): Promise<unknown> {
	return runWithStartContext(
		{
			getRouter: () => {
				throw new Error("Router is not available in server-fn tests");
			},
			request: new Request("http://localhost:3000/"),
			startOptions: {},
			contextAfterGlobalMiddlewares: {},
			executedRequestMiddlewares: new Set(),
			handlerType: "serverFn",
		},
		() => confirmPhotoUpload({ data } as never),
	);
}

describe("confirmPhotoUpload server function", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.requireUser.mockResolvedValue({
			id: "user-a",
			name: "Ada",
			email: "ada@example.com",
		});
		mocks.assertRateLimit.mockResolvedValue(undefined);
		mocks.confirmUploadForUser.mockResolvedValue({ id: "photo-a" });
	});

	it("rate-limits confirmations per user before touching S3 or the database", async () => {
		const input = {
			key: "users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
			takenOn: "2026-01-01",
			contentType: "image/jpeg" as const,
			sizeBytes: 1000,
		};

		// In Vitest the untransformed server function executes the client
		// middleware wrapper, which discards the handler's return value; the
		// side effects below are the observable contract for this test.
		await expect(callConfirmPhotoUpload(input)).resolves.toBeUndefined();

		expect(mocks.assertRateLimit).toHaveBeenCalledWith(
			"photo-confirm:user-a",
			3600,
			expect.any(Number),
			"Too many upload confirmations. Try again later.",
		);
		const [, , max] = mocks.assertRateLimit.mock.calls[0] ?? [];
		expect(max).toBeGreaterThanOrEqual(120);
		const rateLimitOrder = mocks.assertRateLimit.mock.invocationCallOrder[0];
		const confirmOrder = mocks.confirmUploadForUser.mock.invocationCallOrder[0];
		expect(rateLimitOrder).toBeLessThan(
			confirmOrder ?? Number.MAX_SAFE_INTEGER,
		);
		expect(mocks.confirmUploadForUser).toHaveBeenCalledWith("user-a", input);
	});

	it("does not confirm when the rate limit is exhausted", async () => {
		mocks.assertRateLimit.mockRejectedValue(
			new AppError(
				"Too many upload confirmations. Try again later.",
				"TOO_MANY_REQUESTS",
			),
		);

		await expect(
			callConfirmPhotoUpload({
				key: "users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
				takenOn: "2026-01-01",
				contentType: "image/jpeg",
				sizeBytes: 1000,
			}),
		).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
		expect(mocks.confirmUploadForUser).not.toHaveBeenCalled();
	});
});

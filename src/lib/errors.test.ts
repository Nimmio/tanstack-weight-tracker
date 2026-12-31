import { describe, expect, it } from "vitest";
import { AppError, httpStatusForErrorCode, isAppError } from "./errors";

describe("httpStatusForErrorCode", () => {
	it("maps application error codes to HTTP statuses", () => {
		expect(httpStatusForErrorCode("UNAUTHORIZED")).toBe(401);
		expect(httpStatusForErrorCode("NOT_FOUND")).toBe(404);
		expect(httpStatusForErrorCode("CONFLICT")).toBe(409);
		expect(httpStatusForErrorCode("TOO_MANY_REQUESTS")).toBe(429);
		expect(httpStatusForErrorCode("INVALID")).toBe(400);
	});
});

describe("isAppError", () => {
	it("recognises AppError instances and cross-boundary clones", () => {
		expect(isAppError(new AppError("Nope", "INVALID"))).toBe(true);
		const clone = Object.assign(new Error("Nope"), {
			name: "AppError",
			code: "INVALID",
		});
		expect(isAppError(clone)).toBe(true);
		expect(isAppError(new Error("Nope"))).toBe(false);
		expect(isAppError(null)).toBe(false);
	});
});

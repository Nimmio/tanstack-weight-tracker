import { describe, expect, it } from "vitest";
import { appErrorAdapter } from "./app-error-adapter";
import { AppError } from "./errors";

describe("appErrorAdapter", () => {
	it("keeps message and code across a round trip", () => {
		const error = new AppError("Invalid password", "INVALID");
		expect(appErrorAdapter.test(error)).toBe(true);

		const restored = appErrorAdapter.fromSerializable(
			appErrorAdapter.toSerializable(error),
		);

		expect(restored).toBeInstanceOf(AppError);
		expect(restored).toMatchObject({
			message: "Invalid password",
			code: "INVALID",
		});
	});

	it("ignores plain errors", () => {
		expect(appErrorAdapter.test(new Error("Invalid password"))).toBe(false);
		expect(appErrorAdapter.test(null)).toBe(false);
	});
});

import { describe, expect, it } from "vitest";
import { passwordToCheck } from "./password-check";

describe("passwordToCheck", () => {
	const body = { password: "first", newPassword: "second" };

	it.each([
		["/sign-up/email", "first"],
		["/change-password", "second"],
		["/reset-password", "second"],
	])("reads the new password for %s", (path, expected) => {
		expect(passwordToCheck(path, body)).toBe(expected);
	});

	it("ignores other paths and unusable bodies", () => {
		expect(passwordToCheck("/sign-in/email", body)).toBeNull();
		expect(passwordToCheck(undefined, body)).toBeNull();
		expect(passwordToCheck("/reset-password", undefined)).toBeNull();
		expect(passwordToCheck("/reset-password", { newPassword: "" })).toBeNull();
		expect(passwordToCheck("/reset-password", { newPassword: 1 })).toBeNull();
	});
});

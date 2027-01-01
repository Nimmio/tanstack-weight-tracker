import { afterEach, describe, expect, it } from "vitest";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { toSafeErrorMessage } from "./safe-errors";

const appError = (message: string) =>
	Object.assign(new Error(message), { name: "AppError", code: "INVALID" });

describe("toSafeErrorMessage", () => {
	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it("falls back to the localized fallback for unknown errors", () => {
		expect(toSafeErrorMessage(new Error("Database exploded"), "Failed")).toBe(
			"Failed",
		);
	});

	it("localizes known AppError messages", () => {
		expect(toSafeErrorMessage(appError("Invalid password"), "Failed")).toBe(
			"Invalid password",
		);

		overwriteGetLocale(() => "de");
		expect(toSafeErrorMessage(appError("Invalid password"), "Failed")).toBe(
			"Ungültiges Passwort",
		);
	});

	it("passes through other AppError messages allowed by the server", () => {
		expect(toSafeErrorMessage(appError("Entry limit reached"), "Failed")).toBe(
			"Entry limit reached",
		);
	});
});

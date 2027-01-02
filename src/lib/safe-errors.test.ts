import { afterEach, describe, expect, it } from "vitest";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { AppError } from "./errors";
import { safeErrorReason, toSafeErrorMessage } from "./safe-errors";
import { UploadError } from "./upload";

describe("safeErrorReason", () => {
	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it("returns null for unknown errors and unknown AppError messages", () => {
		expect(safeErrorReason(new Error("Database exploded"))).toBeNull();
		expect(safeErrorReason(new TypeError("x is not a function"))).toBeNull();
		expect(safeErrorReason(new AppError("Not found", "NOT_FOUND"))).toBeNull();
		expect(safeErrorReason(undefined)).toBeNull();
		expect(
			toSafeErrorMessage(
				new AppError("Invalid cursor", "BAD_REQUEST"),
				"Failed",
			),
		).toBe("Failed");
	});

	it.each([
		"Failed to fetch",
		"NetworkError when attempting to fetch resource.",
		"Load failed",
	])("explains the network error %s", (message) => {
		expect(safeErrorReason(new TypeError(message))).toBe(
			"Couldn't reach the server. Check your connection and try again.",
		);
	});

	it("explains uploads that were cut off, but not rejected ones", () => {
		for (const reason of ["network", "timeout"] as const) {
			expect(safeErrorReason(new UploadError(reason, "raw detail"))).toBe(
				"Couldn't reach the server. Check your connection and try again.",
			);
		}
		expect(
			safeErrorReason(new UploadError("rejected", "Upload failed (403)")),
		).toBeNull();
	});

	it("explains rate limits by code", () => {
		expect(safeErrorReason(new AppError("Anything", "TOO_MANY_REQUESTS"))).toBe(
			"Too many attempts. Please try again later.",
		);
	});

	it.each([
		["Invalid password", "Ungültiges Passwort"],
		[
			"Entry limit reached",
			"Du hast die maximale Anzahl an Einträgen erreicht.",
		],
		[
			"An entry for this date already exists",
			"Für dieses Datum gibt es bereits einen Eintrag.",
		],
		[
			"Storage limit reached",
			"Dein Fotospeicher ist voll. Lösche Fotos, um neue hinzuzufügen.",
		],
		[
			"Too many uploads in progress. Finish or cancel the others first.",
			"Zu viele offene Uploads. Versuche es in 15 Minuten noch einmal.",
		],
		["Unauthorized", "Du bist abgemeldet. Melde dich erneut an."],
	])("translates %s", (message, german) => {
		overwriteGetLocale(() => "de");
		expect(safeErrorReason(new AppError(message, "CONFLICT"))).toBe(german);
		expect(toSafeErrorMessage(new AppError(message, "CONFLICT"), "x")).toBe(
			german,
		);
	});

	it("passes the weight unit to validation messages", () => {
		const error = new AppError("Weight must be at least 20 kg", "INVALID");
		expect(safeErrorReason(error, "LB")).toContain("44.1");
	});
});

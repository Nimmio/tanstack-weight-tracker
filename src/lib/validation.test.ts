import { afterEach, describe, expect, it } from "vitest";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { localizeValidationMessage } from "./validation";

describe("localizeValidationMessage", () => {
	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it("translates shared validation messages into German", () => {
		overwriteGetLocale(() => "de");

		expect(localizeValidationMessage("Email is required")).toBe(
			"E-Mail ist erforderlich",
		);
		expect(localizeValidationMessage("Enter a valid email")).toBe(
			"Gib eine gültige E-Mail-Adresse ein",
		);
		expect(localizeValidationMessage("Name is required")).toBe(
			"Name ist erforderlich",
		);
		expect(localizeValidationMessage("Name is too long")).toBe(
			"Der Name ist zu lang",
		);
		expect(localizeValidationMessage("Photo must be 10 MB or smaller")).toBe(
			"Das Foto darf höchstens 10 MB groß sein",
		);
		expect(localizeValidationMessage("Weight must be at least 20 kg")).toBe(
			"Das Gewicht muss mindestens 20 kg betragen",
		);
	});

	it("leaves unknown messages unchanged", () => {
		expect(localizeValidationMessage("Some server detail")).toBe(
			"Some server detail",
		);
	});
});

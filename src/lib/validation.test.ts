import { afterEach, describe, expect, it } from "vitest";
import { upsertGoalSchema } from "#/features/goal/schemas";
import { createWeightSchema } from "#/features/weights/schemas";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { idSchema, localizeValidationMessage } from "./validation";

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

	it("maps schema error codes with the display unit", () => {
		overwriteGetLocale(() => "en");
		const weight = createWeightSchema.safeParse({
			date: "2026-01-01",
			weightKg: 10,
		});
		expect(weight.success).toBe(false);
		const weightMessage = weight.error?.issues[0]?.message ?? "";
		expect(weightMessage.startsWith("{")).toBe(true);
		expect(localizeValidationMessage(weightMessage)).toBe(
			"Weight must be at least 20 kg",
		);
		expect(localizeValidationMessage(weightMessage, "LB")).toBe(
			"Weight must be at least 44.1 lb",
		);

		const goal = upsertGoalSchema.safeParse({
			targetWeightKg: 70,
			bandKg: 0.05,
		});
		expect(goal.success).toBe(false);
		const bandMessage = goal.error?.issues[0]?.message ?? "";
		expect(localizeValidationMessage(bandMessage, "LB")).toBe(
			"Band must be at least 0.2 lb",
		);
	});

	it("maps schema error codes into German with locale number formatting", () => {
		overwriteGetLocale(() => "de");
		const weight = createWeightSchema.safeParse({
			date: "2026-01-01",
			weightKg: 600,
		});
		expect(
			localizeValidationMessage(weight.error?.issues[0]?.message ?? "", "LB"),
		).toBe("Das Gewicht darf höchstens 1.102,3 lb betragen");

		const invalidDate = createWeightSchema.safeParse({
			date: "2026-02-30",
			weightKg: 70,
		});
		expect(
			localizeValidationMessage(invalidDate.error?.issues[0]?.message ?? ""),
		).toBe("Gib ein gültiges Datum ein");
	});
});

describe("idSchema", () => {
	it("accepts non-empty IDs up to 64 characters", () => {
		expect(idSchema.safeParse("a").success).toBe(true);
		expect(idSchema.safeParse("a".repeat(64)).success).toBe(true);
		expect(idSchema.safeParse("").success).toBe(false);
		expect(idSchema.safeParse("a".repeat(65)).success).toBe(false);
	});
});

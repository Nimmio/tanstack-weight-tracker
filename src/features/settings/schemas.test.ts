import { describe, expect, it } from "vitest";
import { MAX_NAME_LENGTH } from "#/features/auth/schemas";
import {
	heightCmSchema,
	localeSchema,
	nameSchema,
	normalizeLocale,
	updateHeightSchema,
	updateLocaleSchema,
} from "./schemas";

describe("nameSchema", () => {
	it("trims a valid name", () => {
		expect(nameSchema.parse("  Grace Hopper  ")).toBe("Grace Hopper");
	});

	it("rejects empty and whitespace-only names", () => {
		expect(nameSchema.safeParse("").success).toBe(false);
		expect(nameSchema.safeParse("   ").success).toBe(false);
	});

	it("rejects names over the shared maximum length", () => {
		expect(nameSchema.safeParse("a".repeat(MAX_NAME_LENGTH + 1)).success).toBe(
			false,
		);
		expect(nameSchema.safeParse("a".repeat(MAX_NAME_LENGTH)).success).toBe(
			true,
		);
	});
});

describe("heightCmSchema", () => {
	it("accepts 100-250 cm and rejects values outside the range", () => {
		expect(heightCmSchema.safeParse(100).success).toBe(true);
		expect(heightCmSchema.safeParse(250).success).toBe(true);
		expect(heightCmSchema.safeParse(99.9).success).toBe(false);
		expect(heightCmSchema.safeParse(250.1).success).toBe(false);
	});

	it("allows clearing the optional height", () => {
		expect(updateHeightSchema.safeParse({ heightCm: null }).success).toBe(true);
		expect(updateHeightSchema.safeParse({ heightCm: 175.5 }).success).toBe(
			true,
		);
	});
});

describe("locale schemas", () => {
	it("accepts only supported Paraglide locales", () => {
		expect(localeSchema.safeParse("en").success).toBe(true);
		expect(localeSchema.safeParse("de").success).toBe(true);
		expect(localeSchema.safeParse("fr").success).toBe(false);
		expect(updateLocaleSchema.safeParse({ locale: "de" }).success).toBe(true);
		expect(updateLocaleSchema.safeParse({ locale: "fr" }).success).toBe(false);
	});

	it("normalizes untrusted stored values to English", () => {
		expect(normalizeLocale("de")).toBe("de");
		expect(normalizeLocale("en")).toBe("en");
		expect(normalizeLocale("fr")).toBe("en");
		expect(normalizeLocale(null)).toBe("en");
	});
});

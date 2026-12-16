import { describe, expect, it } from "vitest";
import { MAX_NAME_LENGTH } from "#/features/auth/schemas";
import { nameSchema } from "./schemas";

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

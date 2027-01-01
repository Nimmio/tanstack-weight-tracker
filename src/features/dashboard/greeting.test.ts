import { describe, expect, it } from "vitest";
import { greetingName } from "./greeting";

describe("greetingName", () => {
	it("keeps short full names including titles", () => {
		expect(greetingName("Dr. Anna")).toBe("Dr. Anna");
	});

	it("falls back to the first token for long names", () => {
		expect(greetingName("Dr. Anna Katharina Müller-Lüdenscheidt")).toBe("Dr.");
	});

	it("normalizes whitespace and handles empty names", () => {
		expect(greetingName("  Anna   Müller ")).toBe("Anna Müller");
		expect(greetingName("   ")).toBeNull();
		expect(greetingName(null)).toBeNull();
	});
});

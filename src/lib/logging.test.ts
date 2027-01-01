import { afterEach, describe, expect, it, vi } from "vitest";
import { logError } from "./logging";

describe("logError", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("logs only name, code, and the first message line", () => {
		const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
		const prismaError = Object.assign(
			new Error(
				"Invalid `prisma.user.findUnique()` invocation:\n" +
					"Argument `where`: { email: 'victim@example.com' }\n" +
					"SELECT * FROM users WHERE email = 'victim@example.com'",
			),
			{
				name: "PrismaClientValidationError",
				code: "P2002",
				meta: { target: ["email"], secret: "victim@example.com" },
			},
		);

		logError("[test] Failed:", prismaError);

		expect(errorLog).toHaveBeenCalledTimes(1);
		const line = String(errorLog.mock.calls[0]?.[0]);
		expect(line).toBe(
			"[test] Failed: PrismaClientValidationError (P2002): Invalid `prisma.user.findUnique()` invocation:",
		);
		expect(line).not.toContain("victim@example.com");
		expect(line).not.toContain("SELECT");
		expect(errorLog.mock.calls[0]).toHaveLength(1);
	});

	it("redacts query strings and caps long messages", () => {
		const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

		logError(
			"[url]",
			new Error(
				`Request failed for /reset-password?token=secret ${"x".repeat(500)}`,
			),
		);

		const line = String(errorLog.mock.calls[0]?.[0]);
		expect(line).not.toContain("secret");
		expect(line).toContain("/reset-password?[redacted]");
		expect(line.length).toBeLessThan(400);
	});

	it("handles non-Error values and unsafe names", () => {
		const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

		logError("[plain]", "boom\nrest");
		logError("[unsafe]", { name: "bad name\n", code: "bad code" });

		expect(String(errorLog.mock.calls[0]?.[0])).toBe("[plain] Error: boom");
		expect(String(errorLog.mock.calls[1]?.[0])).toBe("[unsafe] Error");
	});
});

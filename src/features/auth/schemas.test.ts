import { describe, expect, it } from "vitest";
import { changeEmailSchema, changePasswordSchema } from "./schemas";

describe("account schemas", () => {
	it("requires a current password and a 12-character new password", () => {
		expect(
			changePasswordSchema.safeParse({
				currentPassword: "",
				newPassword: "new-correct-horse-battery",
			}).success,
		).toBe(false);
		expect(
			changePasswordSchema.safeParse({
				currentPassword: "old-correct-horse-battery",
				newPassword: "short",
			}).success,
		).toBe(false);
		expect(
			changePasswordSchema.parse({
				currentPassword: "old-correct-horse-battery",
				newPassword: "new-correct-horse-battery",
			}).revokeOtherSessions,
		).toBe(false);
	});

	it("normalizes a valid new email and requires the current password", () => {
		const parsed = changeEmailSchema.parse({
			newEmail: "  New@Example.COM ",
			currentPassword: "correct-horse-battery",
		});
		expect(parsed.newEmail).toBe("new@example.com");

		expect(
			changeEmailSchema.safeParse({
				newEmail: "not-an-email",
				currentPassword: "correct-horse-battery",
			}).success,
		).toBe(false);
		expect(
			changeEmailSchema.safeParse({
				newEmail: "new@example.com",
				currentPassword: "",
			}).success,
		).toBe(false);
	});
});

import { describe, expect, it } from "vitest";
import {
	changeEmailSchema,
	changePasswordSchema,
	signupFormSchema,
	signupSchema,
} from "./schemas";

describe("account schemas", () => {
	it("requires a current password and a six-character new password", () => {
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
			changePasswordSchema.safeParse({
				currentPassword: "old-correct-horse-battery",
				newPassword: "secret",
			}).success,
		).toBe(true);
		expect(
			changePasswordSchema.parse({
				currentPassword: "old-correct-horse-battery",
				newPassword: "new-correct-horse-battery",
			}).revokeOtherSessions,
		).toBe(false);
	});

	it("accepts a six-character signup password only when repeated", () => {
		const base = {
			name: "Ada",
			email: "ada@example.com",
			password: "secret",
		};
		expect(
			signupSchema.safeParse({ ...base, confirmPassword: "secret" }).success,
		).toBe(true);
		expect(
			signupSchema.safeParse({ ...base, confirmPassword: "other" }).success,
		).toBe(true);
		expect(
			signupFormSchema.safeParse({ ...base, confirmPassword: "secret" })
				.success,
		).toBe(true);
		expect(
			signupFormSchema.safeParse({ ...base, confirmPassword: "other" }).success,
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

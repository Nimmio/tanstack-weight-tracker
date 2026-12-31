import { z } from "zod";

/** Maximum length for a display name. */
export const MAX_NAME_LENGTH = 100;

/** Shared server/client validation for email sign-in. */
export const loginSchema = z.object({
	email: z.string().min(1, "Email is required").email("Enter a valid email"),
	password: z.string().min(1, "Password is required"),
});

/** Shared server/client validation for email sign-up. */
export const signupSchema = z.object({
	name: z
		.string()
		.trim()
		.min(1, "Name is required")
		.max(MAX_NAME_LENGTH, "Name is too long"),
	email: z.string().min(1, "Email is required").email("Enter a valid email"),
	password: z.string().min(8, "Use at least 8 characters").max(128),
	confirmPassword: z.string().min(1, "Confirm your password").max(128),
});

/** Sign-up validation including the password confirmation match. */
export const signupFormSchema = signupSchema.refine(
	(values) => values.password === values.confirmPassword,
	{ path: ["confirmPassword"], message: "Passwords do not match" },
);

/** Validation for changing the signed-in user's password. */
export const changePasswordSchema = z.object({
	currentPassword: z.string().min(1, "Current password is required").max(128),
	newPassword: z.string().min(8, "Use at least 8 characters").max(128),
	revokeOtherSessions: z.boolean().default(false),
});

/** Validation for requesting an email-address change. */
export const changeEmailSchema = z.object({
	newEmail: z
		.string()
		.trim()
		.min(1, "Email is required")
		.email("Enter a valid email")
		.transform((value) => value.toLowerCase()),
	currentPassword: z.string().min(1, "Password is required").max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ChangeEmailInput = z.infer<typeof changeEmailSchema>;

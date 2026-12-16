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
	password: z.string().min(12, "Use at least 12 characters").max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;

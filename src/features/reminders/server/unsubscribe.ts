import { createSignedToken, verifySignedToken } from "#/lib/signed-token";
import { createUnsubscribeHandler } from "#/lib/unsubscribe-handler";
import { disableReminder } from "./reminders.repo";

// Kept stable so tokens in already-delivered reminder emails remain valid.
const PURPOSE = "reminder-unsubscribe";

/**
 * Signs a user ID for use in an unsubscribe link.
 *
 * @param userId - The user's ID.
 * @returns An opaque URL-safe token.
 */
export function createUnsubscribeToken(userId: string): string {
	return createSignedToken(PURPOSE, userId);
}

/**
 * Verifies an unsubscribe token and returns the user ID it belongs to.
 *
 * @param token - The token from the email link.
 * @returns The user ID, or null when the token is invalid or tampered with.
 */
export function verifyUnsubscribeToken(token: string): string | null {
	return verifySignedToken(PURPOSE, token);
}

/**
 * Handles the reminder unsubscribe link. GET only renders a confirmation
 * form; POST (form submit or RFC 8058 one-click) turns reminders off.
 */
export const handleReminderUnsubscribe = createUnsubscribeHandler({
	purpose: PURPOSE,
	disable: disableReminder,
	messages: {
		confirmTitle: "unsubscribe_reminders_confirm_title",
		confirmBody: "unsubscribe_reminders_confirm_body",
		confirmButton: "unsubscribe_confirm_button",
		done: "unsubscribe_reminders_done",
	},
});

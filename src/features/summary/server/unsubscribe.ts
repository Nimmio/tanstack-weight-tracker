import { prisma } from "#/db";
import { createSignedToken, verifySignedToken } from "#/lib/signed-token";
import { createUnsubscribeHandler } from "#/lib/unsubscribe-handler";

// Kept stable so tokens in already-delivered summary emails remain valid.
const PURPOSE = "weekly-summary-unsubscribe";

/**
 * Creates a signed token for the weekly-summary unsubscribe link.
 *
 * @param userId - The user's ID.
 * @returns A URL-safe token.
 */
export function createWeeklySummaryUnsubscribeToken(userId: string): string {
	return createSignedToken(PURPOSE, userId);
}

/**
 * Verifies a weekly-summary unsubscribe token.
 *
 * @param token - Token from the email link.
 * @returns The user ID, or null when invalid.
 */
export function verifyWeeklySummaryUnsubscribeToken(
	token: string,
): string | null {
	return verifySignedToken(PURPOSE, token);
}

/**
 * Handles the weekly-summary unsubscribe link. GET only renders a confirmation
 * form; POST (form submit or RFC 8058 one-click) turns the summary off.
 */
export const handleWeeklySummaryUnsubscribe = createUnsubscribeHandler({
	purpose: PURPOSE,
	disable: async (userId) => {
		const result = await prisma.userSettings.updateMany({
			where: { userId },
			data: { weeklySummary: false },
		});
		return result.count === 1;
	},
	messages: {
		confirmTitle: "unsubscribe_summary_confirm_title",
		confirmBody: "unsubscribe_summary_confirm_body",
		confirmButton: "unsubscribe_confirm_button",
		done: "unsubscribe_summary_done",
	},
});

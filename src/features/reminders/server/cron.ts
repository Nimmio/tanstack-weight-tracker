import { timingSafeEqual } from "node:crypto";
import { env } from "#/env";
import { sendWeeklySummaries } from "#/features/summary/server/summary.service";
import { isEmailConfigured } from "#/lib/email";
import { sendDueReminders } from "./reminders.service";

/**
 * Compares two secrets without leaking their length through timing.
 *
 * @param provided - Header value sent by the caller.
 * @param expected - Configured secret.
 * @returns True when both match exactly.
 */
function secretsMatch(provided: string, expected: string): boolean {
	const a = Buffer.from(provided);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Protected worker endpoint handler for daily reminders. Requires the
 * `x-cron-secret` header to match `CRON_SECRET`; an unset secret disables the
 * endpoint entirely.
 *
 * @param request - Incoming cron request.
 * @param now - Current instant, injectable for tests.
 * @returns JSON counts on success, or an error status.
 */
export async function handleReminderCron(
	request: Request,
	now = new Date(),
): Promise<Response> {
	if (request.method !== "POST") {
		return Response.json(
			{ error: "Method not allowed" },
			{ status: 405, headers: { Allow: "POST" } },
		);
	}

	const secret = env.CRON_SECRET;
	if (!secret) {
		return Response.json({ error: "Cron is not configured" }, { status: 503 });
	}

	const provided = request.headers.get("x-cron-secret");
	if (!provided || !secretsMatch(provided, secret)) {
		return Response.json({ error: "Unauthorized" }, { status: 401 });
	}

	if (!isEmailConfigured()) {
		return Response.json({ error: "Email is not configured" }, { status: 503 });
	}

	try {
		const reminders = await sendDueReminders(now);
		const weeklySummaries = await sendWeeklySummaries(now);
		return Response.json({ ...reminders, weeklySummaries }, { status: 200 });
	} catch (error) {
		console.error("[reminders] Cron run failed", error);
		return Response.json({ error: "Reminder run failed" }, { status: 500 });
	}
}

import { createFileRoute } from "@tanstack/react-router";
import { handleReminderCron } from "#/features/reminders/server/cron";

export const Route = createFileRoute("/api/cron/reminders")({
	server: {
		handlers: {
			POST: ({ request }) => handleReminderCron(request),
		},
	},
});

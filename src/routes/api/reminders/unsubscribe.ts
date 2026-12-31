import { createFileRoute } from "@tanstack/react-router";
import { handleReminderUnsubscribe } from "#/features/reminders/server/unsubscribe";

export const Route = createFileRoute("/api/reminders/unsubscribe")({
	server: {
		handlers: {
			GET: ({ request }) => handleReminderUnsubscribe(request),
			POST: ({ request }) => handleReminderUnsubscribe(request),
		},
	},
});

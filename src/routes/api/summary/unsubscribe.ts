import { createFileRoute } from "@tanstack/react-router";
import { handleWeeklySummaryUnsubscribe } from "#/features/summary/server/unsubscribe";

export const Route = createFileRoute("/api/summary/unsubscribe")({
	server: {
		handlers: {
			GET: ({ request }) => handleWeeklySummaryUnsubscribe(request),
			POST: ({ request }) => handleWeeklySummaryUnsubscribe(request),
		},
	},
});

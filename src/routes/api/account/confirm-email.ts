import { createFileRoute } from "@tanstack/react-router";
import {
	handleConfirmEmailGet,
	handleConfirmEmailPost,
} from "#/features/auth/server/confirm-email";

export const Route = createFileRoute("/api/account/confirm-email")({
	server: {
		handlers: {
			GET: ({ request }) => handleConfirmEmailGet(request),
			POST: ({ request }) => handleConfirmEmailPost(request),
		},
	},
});

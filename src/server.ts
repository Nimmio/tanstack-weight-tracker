import handler from "@tanstack/react-start/server-entry";
import { paraglideMiddleware } from "./paraglide/server";

/**
 * Server entry that keeps the Paraglide locale (for example `/de/settings`)
 * available during server rendering. TanStack Router owns URL rewriting, so the
 * middleware receives the original request.
 */
export default {
	fetch(req: Request) {
		return paraglideMiddleware(req, () => handler.fetch(req));
	},
};

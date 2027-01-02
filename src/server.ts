import handler from "@tanstack/react-start/server-entry";
import { localeRedirectResponse } from "./lib/locale-redirect";
import { paraglideMiddleware } from "./paraglide/server";

/**
 * Server entry that keeps the Paraglide locale (for example `/de/settings`)
 * available during server rendering. TanStack Router owns URL rewriting, so the
 * middleware receives the original request. Page requests without a language
 * prefix are first sent to the language the user chose earlier.
 */
export default {
	fetch(req: Request) {
		return (
			localeRedirectResponse(req) ??
			paraglideMiddleware(req, () => handler.fetch(req))
		);
	},
};

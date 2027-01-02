import { QueryClientProvider } from "@tanstack/react-query";
import {
	createHashHistory,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { type MouseEvent, useState } from "react";
import { getContext } from "#/integrations/tanstack-query/root-provider";
import { routeTree } from "#/routeTree.gen";
import { DemoBar } from "./DemoBar";
import { useDemoLocale, useDemoRevision } from "./demo-session";

/** Page addresses stay behind the `#`, so any static host can serve them. */
const history = createHashHistory();

function createApp() {
	const context = getContext();
	const router = createRouter({
		routeTree,
		context,
		history,
		scrollRestoration: true,
		defaultPreload: "intent",
		defaultPreloadStaleTime: 0,
	});
	return { router, queryClient: context.queryClient };
}

/**
 * Makes the skip link work: with page addresses behind the `#`, following it
 * would open an unknown page.
 *
 * @param event - Any click in the app.
 */
function handleSkipLink(event: MouseEvent): void {
	const link = (event.target as Element).closest('a[href="#main"]');
	const main = document.getElementById("main");
	if (!link || !main) return;
	event.preventDefault();
	main.tabIndex = -1;
	main.style.outline = "none";
	main.focus();
}

/**
 * The app itself with its own router and cache.
 *
 * @returns The current page.
 */
function App() {
	const [{ router, queryClient }] = useState(createApp);

	return (
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>
	);
}

/**
 * The app with its demo bar. A reset or a new language starts a fresh router and
 * an empty cache, as a page reload would.
 *
 * @returns The demo.
 */
export function DemoApp() {
	const revision = useDemoRevision();
	const locale = useDemoLocale();

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: only catches clicks of the skip link, which is a real link.
		// biome-ignore lint/a11y/useKeyWithClickEvents: Enter on a link also fires a click.
		<div onClick={handleSkipLink}>
			{/* The compiler caches texts, so a new language needs a new component. */}
			<DemoBar key={locale} />
			<App key={revision} />
		</div>
	);
}

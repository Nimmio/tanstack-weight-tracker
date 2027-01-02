import type { QueryClient } from "@tanstack/react-query";
import {
	createRootRouteWithContext,
	HeadContent,
	Outlet,
} from "@tanstack/react-router";
import { AppShell } from "#/components/AppShell";
import { ErrorFallback, NotFound } from "#/components/ErrorFallback";
import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";

/**
 * Root route of the demo. The page itself is the static `index.html`, so this
 * only renders what belongs inside the body.
 */
export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
	{
		beforeLoad: () => {
			document.documentElement.lang = getLocale();
		},
		head: () => ({ meta: [{ title: m.app_title() }] }),
		component: () => (
			<>
				<HeadContent />
				<AppShell>
					<Outlet />
				</AppShell>
			</>
		),
		errorComponent: ({ error, reset }) => (
			<ErrorFallback error={error} reset={reset} />
		),
		notFoundComponent: () => <NotFound />,
	},
);

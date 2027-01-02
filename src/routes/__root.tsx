import { TanStackDevtools } from "@tanstack/react-devtools";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/manrope";
import type { QueryClient } from "@tanstack/react-query";
import {
	createRootRouteWithContext,
	HeadContent,
	Scripts,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { useEffect } from "react";
import { AppShell, BODY_CLASS } from "#/components/AppShell";
import { useServiceWorker } from "#/hooks/use-service-worker";
import { THEME_INIT_SCRIPT } from "#/lib/theme";
import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";
import { ErrorFallback, NotFound } from "../components/ErrorFallback";
import TanStackQueryDevtools from "../integrations/tanstack-query/devtools";
import appCss from "../styles.css?url";

interface MyRouterContext {
	queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
	beforeLoad: async () => {
		// Other redirect strategies are possible; see
		// https://github.com/TanStack/router/tree/main/examples/react/i18n-paraglide#offline-redirect
		if (typeof document !== "undefined") {
			document.documentElement.setAttribute("lang", getLocale());
		}
	},

	head: () => ({
		meta: [
			{
				charSet: "utf-8",
			},
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{
				title: m.app_title(),
			},
			{
				name: "theme-color",
				content: "#f5f6f7",
				media: "(prefers-color-scheme: light)",
			},
			{
				name: "theme-color",
				content: "#0d1214",
				media: "(prefers-color-scheme: dark)",
			},
		],
		links: [
			{
				rel: "stylesheet",
				href: appCss,
			},
			{
				rel: "icon",
				href: "/favicon.svg",
				type: "image/svg+xml",
			},
			{
				rel: "apple-touch-icon",
				href: "/apple-touch-icon.png",
			},
			{
				rel: "manifest",
				href: "/manifest.webmanifest",
			},
		],
	}),
	shellComponent: RootDocument,
	errorComponent: ({ error, reset }) => (
		<ErrorFallback error={error} reset={reset} />
	),
	notFoundComponent: () => <NotFound />,
});

function RootDocument({ children }: { children: React.ReactNode }) {
	useEffect(() => {
		document.documentElement.dataset.hydrated = "true";
	}, []);
	useServiceWorker();

	return (
		<html lang={getLocale()} suppressHydrationWarning>
			<head>
				{/* Static theme bootstrap must run before hydration to avoid a flash. */}
				{/* biome-ignore lint/security/noDangerouslySetInnerHtml: constant string, no user input */}
				<script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
				<HeadContent />
			</head>
			<body className={BODY_CLASS}>
				<AppShell>{children}</AppShell>
				{import.meta.env.DEV ? (
					<TanStackDevtools
						config={{
							position: "bottom-right",
						}}
						plugins={[
							{
								name: "Tanstack Router",
								render: <TanStackRouterDevtoolsPanel />,
							},
							TanStackQueryDevtools,
						]}
					/>
				) : null}
				<Scripts />
			</body>
		</html>
	);
}

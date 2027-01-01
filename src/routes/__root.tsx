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
import { MobileTabBar } from "#/components/MobileTabBar";
import { Toaster } from "#/components/ui/sonner";
import { useServiceWorker } from "#/hooks/use-service-worker";
import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";
import { ErrorFallback, NotFound } from "../components/ErrorFallback";
import Footer from "../components/Footer";
import Header from "../components/Header";
import TanStackQueryDevtools from "../integrations/tanstack-query/devtools";
import appCss from "../styles.css?url";

interface MyRouterContext {
	queryClient: QueryClient;
}

const THEME_INIT_SCRIPT = `(function(){try{var stored=window.localStorage.getItem('theme');var mode=(stored==='light'||stored==='dark'||stored==='auto')?stored:'auto';var prefersDark=window.matchMedia('(prefers-color-scheme: dark)').matches;var resolved=mode==='auto'?(prefersDark?'dark':'light'):mode;var root=document.documentElement;root.classList.remove('light','dark');root.classList.add(resolved);if(mode==='auto'){root.removeAttribute('data-theme')}else{root.setAttribute('data-theme',mode)}root.style.colorScheme=resolved;}catch(e){}})();`;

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
				content: "#e7f3ec",
				media: "(prefers-color-scheme: light)",
			},
			{
				name: "theme-color",
				content: "#102427",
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
			<body className="pb-[calc(6.5rem+env(safe-area-inset-bottom))] font-sans antialiased [overflow-wrap:anywhere] selection:bg-[rgba(79,184,178,0.24)] sm:pb-0">
				<a
					href="#main"
					className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md"
				>
					{m.skip_to_content()}
				</a>
				<Header />
				{children}
				<Footer />
				<MobileTabBar />
				<Toaster
					richColors
					position="bottom-center"
					offset={16}
					mobileOffset={{
						bottom: "calc(6.5rem + env(safe-area-inset-bottom))",
					}}
				/>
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

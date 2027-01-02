import type { ReactNode } from "react";
import Footer from "#/components/Footer";
import Header from "#/components/Header";
import { MobileTabBar } from "#/components/MobileTabBar";
import { Toaster } from "#/components/ui/sonner";
import { m } from "#/paraglide/messages";

/** Classes of the `body` element around {@link AppShell}. */
export const BODY_CLASS =
	"pb-[calc(6.5rem+env(safe-area-inset-bottom))] font-sans antialiased [overflow-wrap:anywhere] selection:bg-[rgba(79,184,178,0.24)] sm:pb-0";

/**
 * Everything that surrounds a page: skip link, header, footer, mobile tab bar,
 * and toasts.
 *
 * @param props.children - The current page.
 * @returns The content of the `body` element.
 */
export function AppShell({ children }: { children: ReactNode }) {
	return (
		<>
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
		</>
	);
}

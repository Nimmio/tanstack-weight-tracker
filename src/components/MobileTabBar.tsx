import { Link, useRouterState } from "@tanstack/react-router";
import {
	History,
	Images,
	LayoutDashboard,
	type LucideIcon,
	Settings,
} from "lucide-react";
import { authClient } from "#/lib/auth-client";
import { isPublicPath } from "#/lib/routes";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages";

/**
 * Shared width and centering for the mobile tab strip and the add FAB layer so
 * both share the same horizontal axis instead of depending on viewport quirks.
 */
export const MOBILE_TAB_BAR_CONTENT_CLASS = "mx-auto w-full max-w-md";

const itemClass =
	"relative flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 py-1 text-[11px] leading-tight font-medium text-muted-foreground transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
// cn() so text-primary reliably replaces text-muted-foreground (merge, not CSS order).
const activeClass = cn(
	itemClass,
	"text-primary after:absolute after:inset-x-3 after:top-0 after:h-0.5 after:rounded-full after:bg-primary",
);

type TabLinkProps = {
	to: string;
	icon: LucideIcon;
	label: string;
	exact?: boolean;
};

function TabLink({ to, icon: Icon, label, exact = false }: TabLinkProps) {
	return (
		<Link
			to={to}
			activeOptions={exact ? { exact: true } : undefined}
			className={itemClass}
			activeProps={{ className: activeClass }}
		>
			<Icon className="size-5" aria-hidden="true" />
			{/* Short bar labels plus 11px type fit 320px without ellipsis. */}
			<span className="w-full text-center leading-tight">{label}</span>
		</Link>
	);
}

/**
 * Bottom navigation for phones with a five-column grid whose empty middle cell
 * is reserved for the add FAB rendered by the header's single AddMenu.
 *
 * @returns The fixed mobile tab bar.
 */
export function MobileTabBar() {
	const { data: session } = authClient.useSession();
	const pathname = useRouterState({
		select: (state) => state.location.pathname,
	});
	if (isPublicPath(pathname) || !session?.user) {
		return null;
	}

	return (
		<nav
			aria-label={m.nav_primary()}
			className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
		>
			<div
				className={cn(
					MOBILE_TAB_BAR_CONTENT_CLASS,
					"grid grid-cols-5 items-center px-2",
				)}
			>
				<TabLink to="/" exact icon={LayoutDashboard} label={m.dashboard()} />
				<TabLink to="/history" icon={History} label={m.history()} />
				<div aria-hidden="true" className="min-h-12" />
				<TabLink to="/photos" icon={Images} label={m.photos()} />
				<TabLink to="/settings" icon={Settings} label={m.tab_settings()} />
			</div>
		</nav>
	);
}

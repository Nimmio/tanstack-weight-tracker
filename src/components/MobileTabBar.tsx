import { Link, useRouterState } from "@tanstack/react-router";
import { History, Images, LayoutDashboard } from "lucide-react";
import { AddMenu } from "#/components/AddMenu";
import { isPublicPath } from "#/lib/routes";
import { m } from "#/paraglide/messages";

const itemClass =
	"flex min-w-16 flex-col items-center gap-0.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/**
 * Bottom navigation for phones. Hidden from the small breakpoint up; the
 * centre action opens the same add menu as the header.
 *
 * @returns The fixed mobile tab bar.
 */
export function MobileTabBar() {
	const pathname = useRouterState({
		select: (state) => state.location.pathname,
	});
	if (isPublicPath(pathname)) {
		return null;
	}

	return (
		<nav
			aria-label={m.nav_primary()}
			className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
		>
			<div className="mx-auto flex max-w-md items-center justify-around px-4">
				<Link
					to="/"
					className={itemClass}
					activeProps={{ className: `${itemClass} text-foreground` }}
				>
					<LayoutDashboard className="size-5" aria-hidden="true" />
					<span>{m.dashboard()}</span>
				</Link>

				<Link
					to="/history"
					className={itemClass}
					activeProps={{ className: `${itemClass} text-foreground` }}
				>
					<History className="size-5" aria-hidden="true" />
					<span>{m.history()}</span>
				</Link>

				<AddMenu variant="tab" enableShortcuts={false} />

				<Link
					to="/photos"
					className={itemClass}
					activeProps={{ className: `${itemClass} text-foreground` }}
				>
					<Images className="size-5" aria-hidden="true" />
					<span>{m.photos()}</span>
				</Link>
			</div>
		</nav>
	);
}

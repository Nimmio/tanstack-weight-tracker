import { Link, useRouterState } from "@tanstack/react-router";
import { AccountMenu } from "#/components/AccountMenu";
import { AddMenu } from "#/components/AddMenu";
import { authClient } from "#/lib/auth-client";
import { isPublicPath } from "#/lib/routes";
import { m } from "#/paraglide/messages";

/**
 * App header with the brand, primary navigation, one add action, and the
 * account menu. Auth screens show only the brand.
 *
 * @returns The sticky site header.
 */
export default function Header() {
	const { data: session } = authClient.useSession();
	const pathname = useRouterState({
		select: (state) => state.location.pathname,
	});
	const isPublic = isPublicPath(pathname);

	return (
		<header className="sticky top-0 z-50 border-b border-[var(--line)] px-4">
			{/* The blur needs its own layer: a backdrop-filter on the header itself
			    would become the containing block of the fixed mobile add button. */}
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 -z-10 bg-[var(--header-bg)] backdrop-blur-lg"
			/>
			<nav
				aria-label={m.nav_primary()}
				className="page-wrap flex items-center gap-x-2 py-2 sm:gap-x-4"
			>
				<Link
					to="/"
					aria-label={m.app_title()}
					className="inline-flex min-w-0 shrink-0 items-center gap-2 rounded-full border border-[var(--chip-line)] bg-[var(--chip-bg)] px-3 py-1.5 text-sm text-foreground no-underline shadow-[0_8px_24px_rgba(30,90,72,0.08)] transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:px-4"
				>
					<span className="brand-dot h-2 w-2 shrink-0 rounded-full" />
					<span className="truncate">{m.app_title()}</span>
				</Link>

				{isPublic ? null : (
					<div className="hidden items-center gap-x-4 text-sm font-semibold sm:flex">
						<Link
							to="/"
							activeOptions={{ exact: true }}
							className="nav-link"
							activeProps={{ className: "nav-link is-active" }}
						>
							{m.dashboard()}
						</Link>
						<Link
							to="/history"
							className="nav-link"
							activeProps={{ className: "nav-link is-active" }}
						>
							{m.history()}
						</Link>
						<Link
							to="/photos"
							className="nav-link"
							activeProps={{ className: "nav-link is-active" }}
						>
							{m.photos()}
						</Link>
					</div>
				)}

				<div className="ml-auto flex items-center gap-1.5 sm:gap-2">
					{!isPublic && session?.user ? <AddMenu /> : null}
					{!isPublic && !session?.user ? (
						<Link
							to="/login"
							className="inline-flex h-8 items-center rounded-md border bg-background px-3 text-sm font-medium whitespace-nowrap shadow-xs transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						>
							{m.sign_in()}
						</Link>
					) : null}
					{isPublic ? null : <AccountMenu />}
				</div>
			</nav>
		</header>
	);
}

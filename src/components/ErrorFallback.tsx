import { Link } from "@tanstack/react-router";
import { Button } from "#/components/ui/button";

type ErrorFallbackProps = {
	error: unknown;
	reset?: () => void;
};

/**
 * Friendly error screen with a retry action.
 *
 * @param props.error - The error thrown during render or loading.
 * @param props.reset - Optional router reset callback.
 * @returns The error page.
 */
export function ErrorFallback({ error, reset }: ErrorFallbackProps) {
	return (
		<main className="page-wrap flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
			<p className="island-kicker">Something went wrong</p>
			<h1 className="display-title text-3xl font-bold text-[var(--sea-ink)]">
				We couldn&apos;t load this page
			</h1>
			<p className="max-w-md text-sm text-muted-foreground">
				{error instanceof Error && error.message
					? error.message
					: "An unexpected error occurred. Please try again."}
			</p>
			<div className="flex gap-2">
				{reset ? (
					<Button type="button" onClick={reset}>
						Try again
					</Button>
				) : null}
				<Button type="button" variant="outline" asChild>
					<Link to="/">Go to dashboard</Link>
				</Button>
			</div>
		</main>
	);
}

/**
 * Not-found screen for unknown routes.
 *
 * @returns The 404 page.
 */
export function NotFound() {
	return (
		<main className="page-wrap flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
			<p className="island-kicker">404</p>
			<h1 className="display-title text-3xl font-bold text-[var(--sea-ink)]">
				Page not found
			</h1>
			<p className="text-sm text-muted-foreground">
				The page you asked for does not exist.
			</p>
			<Button asChild>
				<Link to="/">Go to dashboard</Link>
			</Button>
		</main>
	);
}

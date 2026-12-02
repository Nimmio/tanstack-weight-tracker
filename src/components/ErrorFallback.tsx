import { Link } from "@tanstack/react-router";
import { Button } from "#/components/ui/button";
import { isAppError } from "#/lib/errors";
import { m } from "#/paraglide/messages";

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
		<main
			id="main"
			className="page-wrap flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center"
		>
			<h1 className="display-title text-3xl font-bold text-foreground">
				{m.error_title()}
			</h1>
			<p className="max-w-md text-sm text-muted-foreground">
				{isAppError(error) ? error.message : m.error_body()}
			</p>
			<div className="flex gap-2">
				{reset ? (
					<Button type="button" onClick={reset}>
						{m.try_again()}
					</Button>
				) : null}
				<Button type="button" variant="outline" asChild>
					<Link to="/">{m.go_dashboard()}</Link>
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
		<main
			id="main"
			className="page-wrap flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center"
		>
			<h1 className="display-title text-3xl font-bold text-foreground">
				{m.not_found_title()}
			</h1>
			<p className="text-sm text-muted-foreground">{m.not_found_body()}</p>
			<Button asChild>
				<Link to="/">{m.go_dashboard()}</Link>
			</Button>
		</main>
	);
}

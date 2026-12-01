import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/")({
	component: Home,
});

/**
 * Landing page placeholder. The authenticated dashboard replaces this content
 * once weight entries and goals are implemented.
 *
 * @returns The home page.
 */
function Home() {
	return (
		<main className="page-wrap px-4 pb-8 pt-14">
			<section className="island-shell rounded-[2rem] px-6 py-10 sm:px-10 sm:py-14">
				<p className="island-kicker mb-3">Weight Tracker</p>
				<h1 className="display-title mb-5 max-w-3xl text-4xl font-bold leading-[1.02] tracking-tight text-[var(--sea-ink)] sm:text-6xl">
					Small steps. Clear progress.
				</h1>
				<p className="mb-8 max-w-2xl text-base text-[var(--sea-ink-soft)] sm:text-lg">
					Log your weight, set a goal, and follow the trend over time. Your data
					stays private to your account.
				</p>
			</section>
		</main>
	);
}

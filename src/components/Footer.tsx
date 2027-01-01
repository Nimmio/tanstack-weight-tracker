import { m } from "#/paraglide/messages";

const RELEASES_URL =
	"https://github.com/Nimmio/tanstack-weight-tracker/releases/tag";

/**
 * Site footer with the app version injected at build time.
 *
 * @returns The footer element.
 */
export default function Footer() {
	const year = new Date().getFullYear();
	// Vitest does not run Vite's `define`, so fall back to a plain dev marker.
	const version = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";
	const versionLabel = version === "dev" ? version : `v${version}`;

	return (
		<footer className="mt-12 border-t border-[var(--line)] px-4 pt-8 pb-8 text-[var(--sea-ink-soft)]">
			<div className="page-wrap flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
				<p className="m-0 text-sm">
					&copy; {year} {m.app_title()}. {m.footer_privacy()}
				</p>
				<p className="m-0 text-xs">
					{version === "dev" ? (
						versionLabel
					) : (
						<>
							<a
								href={`${RELEASES_URL}/v${version}`}
								target="_blank"
								rel="noreferrer noopener"
								aria-label={m.footer_release_aria({ version: versionLabel })}
								className="underline underline-offset-2"
							>
								{versionLabel}
							</a>
							<span className="sr-only"> {m.opens_in_new_tab()}</span>
						</>
					)}
				</p>
			</div>
		</footer>
	);
}

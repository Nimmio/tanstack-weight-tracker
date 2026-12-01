import { m } from "#/paraglide/messages";

/**
 * Site footer.
 *
 * @returns The footer element.
 */
export default function Footer() {
	const year = new Date().getFullYear();

	return (
		<footer className="mt-12 border-t border-[var(--line)] px-4 pt-8 pb-8 text-[var(--sea-ink-soft)]">
			<div className="page-wrap flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
				<p className="m-0 text-sm">
					&copy; {year} {m.app_title()}. {m.footer_privacy()}
				</p>
			</div>
		</footer>
	);
}

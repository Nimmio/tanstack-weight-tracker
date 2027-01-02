import { Check, CodeXml, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages";
import { resetDemo } from "./demo-session";

const SOURCE_URL = "https://github.com/Nimmio/tanstack-weight-tracker";
const CONFIRMATION_MS = 2500;

/**
 * Slim bar above the app that explains the demo. On phones both actions are
 * icons, so the text stays short.
 *
 * @returns The demo bar.
 */
export function DemoBar() {
	const [resetAt, setResetAt] = useState(0);

	useEffect(() => {
		if (!resetAt) return;
		const timer = setTimeout(() => setResetAt(0), CONFIRMATION_MS);
		return () => clearTimeout(timer);
	}, [resetAt]);

	const Icon = resetAt ? Check : RotateCcw;
	const resetLabel = resetAt ? m.demo_reset_done() : m.demo_reset();

	return (
		<aside className="border-b bg-primary/5 text-foreground">
			<div className="page-wrap flex items-center">
				<p className="min-w-0 flex-1 py-1 text-xs leading-snug max-[359px]:text-[11px] max-[359px]:tracking-tight sm:text-sm">
					{m.demo_bar_text()}
				</p>
				<div className="-mr-3 flex shrink-0 items-center sm:mr-0">
					<Button
						type="button"
						variant="ghost"
						className="h-10 min-w-10 px-2 text-primary"
						onClick={() => {
							resetDemo();
							setResetAt(Date.now());
						}}
					>
						<Icon className="size-4" aria-hidden="true" />
						<span className="sr-only sm:not-sr-only" aria-live="polite">
							{resetLabel}
						</span>
					</Button>
					<Button
						asChild
						variant="ghost"
						className="h-10 min-w-10 px-2 text-primary"
					>
						<a href={SOURCE_URL} target="_blank" rel="noreferrer noopener">
							<CodeXml className="size-4" aria-hidden="true" />
							<span className="sr-only sm:not-sr-only">{m.demo_source()}</span>
							<span className="sr-only"> {m.opens_in_new_tab()}</span>
						</a>
					</Button>
				</div>
			</div>
		</aside>
	);
}

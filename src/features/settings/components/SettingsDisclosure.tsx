import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

type SettingsDisclosureProps = {
	/** Localized label of the clickable row. */
	title: string;
	children: ReactNode;
};

/**
 * Card-like row that hides rarely used settings until asked for. Built on the
 * native `details` element, so keyboard and screen reader support come with it.
 *
 * @param props.title - Label of the summary row.
 * @param props.children - Content shown when open.
 * @returns The disclosure, closed by default.
 */
export function SettingsDisclosure({
	title,
	children,
}: SettingsDisclosureProps) {
	return (
		<details className="group rounded-xl border bg-card text-card-foreground shadow-xs">
			<summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-2 font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:px-5 [&::-webkit-details-marker]:hidden">
				{title}
				<ChevronDown
					aria-hidden="true"
					className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
				/>
			</summary>
			<div className="px-4 pt-1 pb-5 sm:px-5">{children}</div>
		</details>
	);
}

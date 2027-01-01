import type { ReactNode } from "react";

type SettingsSectionProps = {
	/** Anchor id used by deep links and aria-labelledby. */
	id: string;
	/** Localized section heading. */
	title: string;
	/** Short localized summary shown under the heading. */
	description: string;
	children: ReactNode;
};

/**
 * Titled settings section with a level-two heading and short description.
 * The page composes these sections and keeps no settings logic itself.
 *
 * @param props.id - Anchor id for the section.
 * @param props.title - Section heading.
 * @param props.description - Short description under the heading.
 * @param props.children - Cards belonging to the section.
 * @returns The section wrapper.
 */
export function SettingsSection({
	id,
	title,
	description,
	children,
}: SettingsSectionProps) {
	const headingId = `${id}-heading`;

	return (
		<section id={id} aria-labelledby={headingId} className="space-y-4">
			<div className="space-y-1">
				<h2 id={headingId} className="text-lg font-semibold text-foreground">
					{title}
				</h2>
				<p className="text-sm text-muted-foreground">{description}</p>
			</div>
			{children}
		</section>
	);
}

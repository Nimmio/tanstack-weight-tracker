import type { SectionKey } from "./schemas";

export type VisibleSections = Record<SectionKey, boolean>;

/** Matches the column defaults in the Prisma schema. */
export const DEFAULT_VISIBLE_SECTIONS: VisibleSections = {
	showMeasurements: false,
	showBmi: true,
	showStreak: true,
	showWeekSummary: true,
};

/**
 * Reads which optional sections to show. Missing values use the defaults, so a
 * failed settings request does not hide anything the user expects.
 *
 * @param settings - The user's settings, if loaded.
 * @returns A visibility flag per section.
 */
export function visibleSections(
	settings: Partial<VisibleSections> | null | undefined,
): VisibleSections {
	return {
		showMeasurements:
			settings?.showMeasurements ?? DEFAULT_VISIBLE_SECTIONS.showMeasurements,
		showBmi: settings?.showBmi ?? DEFAULT_VISIBLE_SECTIONS.showBmi,
		showStreak: settings?.showStreak ?? DEFAULT_VISIBLE_SECTIONS.showStreak,
		showWeekSummary:
			settings?.showWeekSummary ?? DEFAULT_VISIBLE_SECTIONS.showWeekSummary,
	};
}

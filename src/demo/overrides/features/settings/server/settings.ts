import { demoFn, demoFnWithInput } from "#/demo/server-fn";
import { type DemoSettings, readState, updateState } from "#/demo/store";
import {
	updateHeightSchema,
	updateLocaleSchema,
	updateSectionsSchema,
	updateSettingsSchema,
	updateWeeklySummarySchema,
} from "#/features/settings/schemas";
import type * as real from "#/features/settings/server/settings";

/**
 * Adds the timestamps the database would provide.
 *
 * @param settings - Stored settings.
 * @returns The settings as the server sends them.
 */
function toDto(settings: DemoSettings) {
	return { ...settings, createdAt: new Date(0), updatedAt: new Date(0) };
}

/**
 * Stores changed settings.
 *
 * @param change - Fields to change.
 * @returns All settings.
 */
function save(change: Partial<DemoSettings>) {
	return updateState((draft) => {
		Object.assign(draft.settings, change);
		return toDto(draft.settings);
	});
}

/** Returns the settings. */
export const getSettings = demoFn<typeof real.getSettings>(() =>
	toDto(readState().settings),
);

/** Changes the weight unit. */
export const updateSettings = demoFnWithInput<typeof real.updateSettings>()(
	updateSettingsSchema,
	({ weightUnit }) => save({ weightUnit }),
);

/** Saves or clears the height. */
export const updateHeight = demoFnWithInput<typeof real.updateHeight>()(
	updateHeightSchema,
	({ heightCm }) => save({ heightCm }),
);

/** Shows or hides optional sections. */
export const updateSections = demoFnWithInput<typeof real.updateSections>()(
	updateSectionsSchema,
	save,
);

/** Stores the weekly summary switch, which is hidden in the demo. */
export const updateWeeklySummary = demoFnWithInput<
	typeof real.updateWeeklySummary
>()(updateWeeklySummarySchema, ({ weeklySummary }) => save({ weeklySummary }));

/** Stores the language; the page itself reads it from `#/demo/locale`. */
export const updateLocale = demoFnWithInput<typeof real.updateLocale>()(
	updateLocaleSchema,
	({ locale }) => save({ locale }),
);

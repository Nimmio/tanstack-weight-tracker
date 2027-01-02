import { createServerFn } from "@tanstack/react-start";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import {
	updateHeightSchema,
	updateLocaleSchema,
	updateSectionsSchema,
	updateSettingsSchema,
	updateWeeklySummarySchema,
} from "../schemas";
import { persistLocaleFromRequest } from "./locale";
import {
	getOrCreateSettings,
	updateHeightForUser,
	updateLocaleForUser,
	updateSectionsForUser,
	updateSettingsForUser,
	updateWeeklySummaryForUser,
} from "./settings.repo";
import { persistTimezoneBestEffort } from "./timezone";

/** Server function that returns the current user's settings. */
export const getSettings = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return getOrCreateSettings(user.id);
	});

/** Server function that updates the current user's weight unit. */
export const updateSettings = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(updateSettingsSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return updateSettingsForUser(user.id, data);
	});

/** Server function that saves or clears the current user's optional height. */
export const updateHeight = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(updateHeightSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return updateHeightForUser(user.id, data.heightCm);
	});

/** Server function that shows or hides the current user's optional sections. */
export const updateSections = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(updateSectionsSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return updateSectionsForUser(user.id, data);
	});

/** Server function that toggles the current user's weekly summary email. */
export const updateWeeklySummary = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(updateWeeklySummarySchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		const settings = await updateWeeklySummaryForUser(
			user.id,
			data.weeklySummary,
		);
		await persistLocaleFromRequest(user.id);
		await persistTimezoneBestEffort(user.id, data.timezone);
		return settings;
	});

/** Server function that stores the current user's language preference. */
export const updateLocale = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(updateLocaleSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return updateLocaleForUser(user.id, data.locale);
	});

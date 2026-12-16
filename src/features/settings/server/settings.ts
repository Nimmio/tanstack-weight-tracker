import { createServerFn } from "@tanstack/react-start";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { updateHeightSchema, updateSettingsSchema } from "../schemas";
import {
	getOrCreateSettings,
	updateHeightForUser,
	updateSettingsForUser,
} from "./settings.repo";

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

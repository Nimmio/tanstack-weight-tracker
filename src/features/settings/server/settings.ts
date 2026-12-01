import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "#/lib/session.server";
import { updateSettingsSchema } from "../schemas";
import { getOrCreateSettings, updateSettingsForUser } from "./settings.repo";

/** Server function that returns the current user's settings. */
export const getSettings = createServerFn({ method: "GET" }).handler(
	async () => {
		const user = await requireUser();
		return getOrCreateSettings(user.id);
	},
);

/** Server function that updates the current user's weight unit. */
export const updateSettings = createServerFn({ method: "POST" })
	.validator(updateSettingsSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return updateSettingsForUser(user.id, data);
	});

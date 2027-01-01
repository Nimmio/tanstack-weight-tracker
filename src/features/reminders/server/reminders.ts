import { createServerFn } from "@tanstack/react-start";
import { persistLocaleFromRequest } from "#/features/settings/server/locale";
import { persistTimezoneBestEffort } from "#/features/settings/server/timezone";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { saveReminderSchema } from "../schemas";
import { getReminderForUser, saveReminderForUser } from "./reminders.service";

/** Server function that returns the current user's reminder settings. */
export const getReminder = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return getReminderForUser(user.id);
	});

/** Server function that saves the current user's reminder settings. */
export const saveReminder = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(saveReminderSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		const saved = await saveReminderForUser(user.id, data);
		await persistLocaleFromRequest(user.id);
		await persistTimezoneBestEffort(user.id, data.timezone);
		return saved;
	});

import { unavailableFn } from "#/demo/server-fn";
import type * as real from "#/features/reminders/server/reminders";

/** Reminders need a mail server; their settings are hidden in the demo. */
export const getReminder = unavailableFn<typeof real.getReminder>();
export const saveReminder = unavailableFn<typeof real.saveReminder>();

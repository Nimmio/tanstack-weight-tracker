import { unavailableFn } from "#/demo/server-fn";
import type * as real from "#/features/export/server/restore";

/** The ZIP backup is made by the server, so restoring is hidden as well. */
export const restoreBackup = unavailableFn<typeof real.restoreBackup>();

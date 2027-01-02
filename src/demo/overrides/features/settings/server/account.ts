import { unavailableFn } from "#/demo/server-fn";
import type * as real from "#/features/settings/server/account";

/** There is no account to delete; the button is hidden in the demo. */
export const deleteAccount = unavailableFn<typeof real.deleteAccount>();

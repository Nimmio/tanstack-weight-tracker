import { DEMO_USER_ID } from "#/demo/sample-data";
import { demoFn } from "#/demo/server-fn";
import { readState } from "#/demo/store";
import type * as real from "#/lib/session";

/** The sample person is always signed in. */
export const getCurrentUser = demoFn<typeof real.getCurrentUser>(() => ({
	id: DEMO_USER_ID,
	name: readState().userName,
	email: "alex@example.com",
}));

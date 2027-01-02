import { createServerFn } from "@tanstack/react-start";
import { assertRateLimit, productionLimit } from "#/lib/limits";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { restoreBackupSchema } from "../backup-schema";
import { restoreBackupForUser } from "./restore.service";

const RESTORE_WINDOW_SECONDS = 60 * 60;
const RESTORE_MAX = productionLimit(10);

/** Adds the missing records of an export to the current user's account. */
export const restoreBackup = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(restoreBackupSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		await assertRateLimit(
			`restore-backup:${user.id}`,
			RESTORE_WINDOW_SECONDS,
			RESTORE_MAX,
			"Too many imports. Try again later.",
		);
		return restoreBackupForUser(user.id, data);
	});

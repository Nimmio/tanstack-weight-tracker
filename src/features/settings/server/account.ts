import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod";
import { auth } from "#/lib/auth";
import { AppError } from "#/lib/errors";
import { assertRateLimit, productionLimit } from "#/lib/limits";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { deleteAccountForUser } from "./account.service";

const DELETE_ATTEMPT_WINDOW_SECONDS = 15 * 60;
const DELETE_ATTEMPT_MAX = productionLimit(5);

/** Deletes the current account after verifying the password. */
export const deleteAccount = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(z.object({ password: z.string().min(1).max(128) }))
	.handler(async ({ data }) => {
		const user = await requireUser();
		const headers = getRequestHeaders();

		await assertRateLimit(
			`delete-account:${user.id}`,
			DELETE_ATTEMPT_WINDOW_SECONDS,
			DELETE_ATTEMPT_MAX,
			"Too many password attempts. Try again later.",
		);

		try {
			await auth.api.verifyPassword({
				headers,
				body: { password: data.password },
			});
		} catch {
			throw new AppError("Invalid password", "INVALID");
		}

		await deleteAccountForUser(user.id);
		return { deleted: true };
	});

import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod";
import { auth } from "#/lib/auth";
import { AppError } from "#/lib/errors";
import { consumeRateLimit } from "#/lib/rate-limit";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { deleteAccountForUser } from "./account.service";

const DELETE_ATTEMPT_WINDOW_SECONDS = 15 * 60;
const DELETE_ATTEMPT_MAX = process.env.NODE_ENV === "production" ? 5 : 1000;

/** Deletes the current account after verifying the password. */
export const deleteAccount = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(z.object({ password: z.string().min(1).max(128) }))
	.handler(async ({ data }) => {
		const user = await requireUser();
		const headers = getRequestHeaders();

		const allowed = await consumeRateLimit(
			`delete-account:${user.id}`,
			DELETE_ATTEMPT_WINDOW_SECONDS,
			DELETE_ATTEMPT_MAX,
		);
		if (!allowed) {
			throw new AppError(
				"Too many password attempts. Try again later.",
				"TOO_MANY_REQUESTS",
			);
		}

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

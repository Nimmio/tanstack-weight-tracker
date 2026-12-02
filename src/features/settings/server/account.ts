import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod";
import { auth } from "#/lib/auth";
import { AppError } from "#/lib/errors";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { deleteAccountForUser } from "./account.service";

/** Deletes the current account after verifying the password. */
export const deleteAccount = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(z.object({ password: z.string().min(1).max(128) }))
	.handler(async ({ data }) => {
		const user = await requireUser();
		const headers = getRequestHeaders();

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

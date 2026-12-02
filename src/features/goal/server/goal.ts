import { createServerFn } from "@tanstack/react-start";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { upsertGoalSchema } from "../schemas";
import { getGoalForUser, upsertGoalForUser } from "./goal.repo";

/** Returns the current user's goal, or null. */
export const getGoal = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return getGoalForUser(user.id);
	});

/** Creates or replaces the current user's goal. */
export const upsertGoal = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(upsertGoalSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return upsertGoalForUser(user.id, data);
	});

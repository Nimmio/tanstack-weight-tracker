import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "#/lib/session.server";
import { upsertGoalSchema } from "../schemas";
import { getGoalForUser, upsertGoalForUser } from "./goal.repo";

/** Returns the current user's goal, or null. */
export const getGoal = createServerFn({ method: "GET" }).handler(async () => {
	const user = await requireUser();
	return getGoalForUser(user.id);
});

/** Creates or replaces the current user's goal. */
export const upsertGoal = createServerFn({ method: "POST" })
	.validator(upsertGoalSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return upsertGoalForUser(user.id, data);
	});

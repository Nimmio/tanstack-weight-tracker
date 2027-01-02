import { createServerFn } from "@tanstack/react-start";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { upsertGoalSchema } from "../schemas";
import {
	completeGoalAndStartNew,
	endActiveGoalForUser,
	getActiveGoal,
	listGoalsForUser,
	upsertGoalForUser,
} from "./goal.repo";

/** Returns the current user's active goal, or null. */
export const getGoal = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return getActiveGoal(user.id);
	});

/** Lists the current user's goals, including completed history. */
export const listGoals = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return listGoalsForUser(user.id);
	});

/** Creates or replaces the current user's active goal. */
export const upsertGoal = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(upsertGoalSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return upsertGoalForUser(user.id, data);
	});

/** Completes the active goal and starts a new active phase. */
export const startNewGoal = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(upsertGoalSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return completeGoalAndStartNew(user.id, data);
	});

/** Ends the current user's active goal, keeping it in the history. */
export const endGoal = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return endActiveGoalForUser(user.id);
	});

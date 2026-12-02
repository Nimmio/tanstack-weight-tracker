import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { createWeightSchema, updateWeightSchema } from "../schemas";
import {
	createWeightForUser,
	listWeightsForUser,
	removeWeightForUser,
	updateWeightForUser,
} from "./weights.service";

/** Lists the current user's weight entries. */
export const listWeights = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return listWeightsForUser(user.id);
	});

/** Creates a weight entry for the current user. */
export const createWeight = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(createWeightSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return createWeightForUser(user.id, data);
	});

/** Updates one of the current user's weight entries. */
export const updateWeight = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(updateWeightSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return updateWeightForUser(user.id, data);
	});

/** Deletes one of the current user's weight entries. */
export const removeWeight = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(z.object({ id: z.string().min(1) }))
	.handler(async ({ data }) => {
		const user = await requireUser();
		const removed = await removeWeightForUser(user.id, data.id);
		return { removed };
	});

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { AppError } from "#/lib/errors";
import { consumeRateLimit } from "#/lib/rate-limit";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import {
	createWeightSchema,
	importWeightsSchema,
	updateWeightSchema,
} from "../schemas";
import {
	createWeightForUser,
	importWeightsForUser,
	listWeightsForUser,
	removeWeightForUser,
	updateWeightForUser,
} from "./weights.service";

const IMPORT_WINDOW_SECONDS = 60 * 60;
const IMPORT_MAX = process.env.NODE_ENV === "production" ? 10 : 1000;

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

/** Imports validated CSV rows for the current user, skipping existing dates. */
export const importWeights = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(importWeightsSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		const allowed = await consumeRateLimit(
			`import-weights:${user.id}`,
			IMPORT_WINDOW_SECONDS,
			IMPORT_MAX,
		);
		if (!allowed) {
			throw new AppError(
				"Too many imports. Try again later.",
				"TOO_MANY_REQUESTS",
			);
		}
		return importWeightsForUser(user.id, data);
	});

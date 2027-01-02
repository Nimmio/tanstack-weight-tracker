import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { assertRateLimit, productionLimit } from "#/lib/limits";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { idSchema } from "#/lib/validation";
import {
	createWeightSchema,
	importWeightsSchema,
	listWeightsPageSchema,
	listWeightsRangeSchema,
	updateWeightSchema,
} from "../schemas";
import {
	createWeightForUser,
	getWeightStatsForUser,
	importWeightsForUser,
	listWeightMonthsForUser,
	listWeightsForUser,
	listWeightsPageForUser,
	listWeightsRangeForUser,
	removeWeightForUser,
	updateWeightForUser,
} from "./weights.service";

const IMPORT_WINDOW_SECONDS = 60 * 60;
const IMPORT_MAX = productionLimit(10);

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
	.validator(z.object({ id: idSchema }))
	.handler(async ({ data }) => {
		const user = await requireUser();
		const removed = await removeWeightForUser(user.id, data.id);
		return { removed };
	});

/** Imports validated CSV rows for the current user, skipping or replacing existing dates. */
export const importWeights = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(importWeightsSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		await assertRateLimit(
			`import-weights:${user.id}`,
			IMPORT_WINDOW_SECONDS,
			IMPORT_MAX,
			"Too many imports. Try again later.",
		);
		return importWeightsForUser(user.id, data);
	});

/** Lists one cursor-paginated page of the current user's weight entries. */
export const listWeightsPage = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.validator(listWeightsPageSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return listWeightsPageForUser(user.id, data);
	});

/** Lists months (`YYYY-MM`) with at least one entry for the current user. */
export const listWeightMonths = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return listWeightMonthsForUser(user.id);
	});

/** Lists the current user's entries in an optional date range. */
export const listWeightsRange = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.validator(listWeightsRangeSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return listWeightsRangeForUser(user.id, data);
	});

/** Returns aggregate statistics for the current user's full weight history. */
export const getWeightStats = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return getWeightStatsForUser(user.id);
	});

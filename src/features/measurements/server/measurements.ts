import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { idSchema } from "#/lib/validation";
import { saveMeasurementSchema } from "../schemas";
import {
	listMeasurements,
	removeMeasurementForUser,
	saveMeasurementForUser,
} from "./measurements.service";

/** Lists the current user's body measurements. */
export const getMeasurements = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return listMeasurements(user.id);
	});

/** Saves or replaces a body measurement for the current user. */
export const saveMeasurement = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(saveMeasurementSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return saveMeasurementForUser(user.id, data);
	});

/** Removes one of the current user's body measurements. */
export const removeMeasurement = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(z.object({ id: idSchema }))
	.handler(async ({ data }) => {
		const user = await requireUser();
		const removed = await removeMeasurementForUser(user.id, data.id);
		return { removed };
	});

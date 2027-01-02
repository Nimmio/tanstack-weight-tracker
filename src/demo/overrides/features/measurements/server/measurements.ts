import { z } from "zod";
import { demoFn, demoFnWithInput } from "#/demo/server-fn";
import { readState, updateState } from "#/demo/store";
import { saveMeasurementSchema } from "#/features/measurements/schemas";
import type * as real from "#/features/measurements/server/measurements";
import { idSchema } from "#/lib/validation";

/** Lists the measurements by date. */
export const getMeasurements = demoFn<typeof real.getMeasurements>(() =>
	structuredClone(readState().measurements).sort((a, b) =>
		`${a.date}${a.createdAt}` < `${b.date}${b.createdAt}` ? -1 : 1,
	),
);

/** Saves a measurement or replaces the one of the same day and type. */
export const saveMeasurement = demoFnWithInput<typeof real.saveMeasurement>()(
	saveMeasurementSchema,
	(data) =>
		updateState((draft) => {
			const now = new Date().toISOString();
			const existing = draft.measurements.find(
				({ date, type }) => date === data.date && type === data.type,
			);
			if (existing) {
				existing.value = data.value;
				existing.updatedAt = now;
				return { ...existing };
			}
			const created = {
				id: crypto.randomUUID(),
				...data,
				createdAt: now,
				updatedAt: now,
			};
			draft.measurements.push(created);
			return { ...created };
		}),
);

/** Removes a measurement. */
export const removeMeasurement = demoFnWithInput<
	typeof real.removeMeasurement
>()(z.object({ id: idSchema }), (data) =>
	updateState((draft) => {
		const before = draft.measurements.length;
		draft.measurements = draft.measurements.filter(({ id }) => id !== data.id);
		return { removed: draft.measurements.length < before };
	}),
);

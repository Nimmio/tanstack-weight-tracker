import { z } from "zod";
import { entryDateSchema } from "#/features/weights/schemas";

/** Supported body measurement types. Lengths are stored in cm, body fat in %. */
export const measurementTypeSchema = z.enum([
	"WAIST",
	"CHEST",
	"HIP",
	"NECK",
	"BODY_FAT",
]);

export type MeasurementType = z.infer<typeof measurementTypeSchema>;

/** Canonical-unit bounds for each measurement type. */
export const MEASUREMENT_LIMITS: Record<
	MeasurementType,
	{ min: number; max: number }
> = {
	WAIST: { min: 20, max: 300 },
	CHEST: { min: 20, max: 300 },
	HIP: { min: 20, max: 300 },
	NECK: { min: 20, max: 300 },
	BODY_FAT: { min: 1, max: 75 },
};

/**
 * Checks whether a type stores a length that needs cm/in conversion.
 *
 * @param type - Measurement type.
 * @returns True for circumference measurements, false for body fat.
 */
export function isLengthMeasurement(type: MeasurementType): boolean {
	return type !== "BODY_FAT";
}

/** Server input for saving a measurement (upserts the same date and type). */
export const saveMeasurementSchema = z
	.object({
		date: entryDateSchema,
		type: measurementTypeSchema,
		value: z.number({ error: "Enter a measurement" }).finite(),
	})
	.superRefine((data, ctx) => {
		const limits = MEASUREMENT_LIMITS[data.type];
		if (data.value < limits.min || data.value > limits.max) {
			ctx.addIssue({
				code: "custom",
				path: ["value"],
				message: isLengthMeasurement(data.type)
					? "Enter a length between 20 and 300 cm"
					: "Enter a body fat percentage between 1 and 75",
			});
		}
	});

export type SaveMeasurementInput = z.infer<typeof saveMeasurementSchema>;

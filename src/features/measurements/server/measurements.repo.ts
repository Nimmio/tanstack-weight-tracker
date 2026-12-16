import { prisma } from "#/db";
import type { MeasurementType, SaveMeasurementInput } from "../schemas";

/** Serializable body measurement row. */
export type MeasurementDto = {
	id: string;
	date: string;
	type: MeasurementType;
	value: number;
	createdAt: string;
	updatedAt: string;
};

/**
 * Converts a plain date string into the UTC date Prisma stores.
 *
 * @param iso - A `YYYY-MM-DD` string.
 * @returns A Date at UTC midnight.
 */
function toDatabaseDate(iso: string): Date {
	return new Date(`${iso}T00:00:00.000Z`);
}

/**
 * Converts a Prisma measurement row into a serializable DTO.
 *
 * @param row - Database row.
 * @returns The API representation.
 */
function toDto(row: {
	id: string;
	date: Date;
	type: MeasurementType;
	value: unknown;
	createdAt: Date;
	updatedAt: Date;
}): MeasurementDto {
	return {
		id: row.id,
		date: row.date.toISOString().slice(0, 10),
		type: row.type,
		value: Number(row.value),
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

/**
 * Lists a user's measurements in ascending date order.
 *
 * @param userId - The authenticated user's ID.
 * @returns The user's measurements.
 */
export async function listMeasurementsForUser(
	userId: string,
): Promise<MeasurementDto[]> {
	const rows = await prisma.measurement.findMany({
		where: { userId },
		orderBy: [{ date: "asc" }, { createdAt: "asc" }],
	});
	return rows.map(toDto);
}

/**
 * Creates or replaces a measurement for the user, date, and type.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated measurement in canonical units.
 * @returns The saved measurement.
 */
export async function upsertMeasurement(
	userId: string,
	input: SaveMeasurementInput,
): Promise<MeasurementDto> {
	const date = toDatabaseDate(input.date);
	const row = await prisma.measurement.upsert({
		where: {
			userId_date_type: { userId, date, type: input.type },
		},
		update: { value: input.value },
		create: {
			userId,
			date,
			type: input.type,
			value: input.value,
		},
	});
	return toDto(row);
}

/**
 * Deletes a measurement owned by the user.
 *
 * @param userId - The authenticated user's ID.
 * @param id - Measurement row ID.
 * @returns True when a row was removed.
 */
export async function removeMeasurement(
	userId: string,
	id: string,
): Promise<boolean> {
	const result = await prisma.measurement.deleteMany({
		where: { id, userId },
	});
	return result.count === 1;
}

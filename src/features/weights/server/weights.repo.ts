import { prisma } from "#/db";
import type { CreateWeightInput, UpdateWeightInput } from "../schemas";

export type WeightEntryDto = {
	id: string;
	date: string;
	weightKg: number;
	note: string | null;
	createdAt: string;
	updatedAt: string;
};

/**
 * Converts a plain date string into the UTC date Prisma stores in a `date`
 * column.
 *
 * @param iso - A `YYYY-MM-DD` string.
 * @returns A Date at UTC midnight.
 */
function toDatabaseDate(iso: string): Date {
	return new Date(`${iso}T00:00:00.000Z`);
}

/**
 * Converts a Prisma row into a serializable DTO with a plain date string.
 *
 * @param row - A database row.
 * @returns The API representation.
 */
function toDto(row: {
	id: string;
	date: Date;
	weightKg: unknown;
	note: string | null;
	createdAt: Date;
	updatedAt: Date;
}): WeightEntryDto {
	return {
		id: row.id,
		date: row.date.toISOString().slice(0, 10),
		weightKg: Number(row.weightKg),
		note: row.note,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

/**
 * Lists a user's weight entries, newest first.
 *
 * @param userId - The authenticated user's ID.
 * @returns The user's entries.
 */
export async function listWeightEntries(
	userId: string,
): Promise<WeightEntryDto[]> {
	const rows = await prisma.weightEntry.findMany({
		where: { userId },
		orderBy: { date: "desc" },
	});
	return rows.map(toDto);
}

/**
 * Finds one user's entry for a date.
 *
 * @param userId - The authenticated user's ID.
 * @param date - A `YYYY-MM-DD` string.
 * @returns The entry, or null.
 */
export async function findWeightEntryByDate(userId: string, date: string) {
	const row = await prisma.weightEntry.findFirst({
		where: { userId, date: toDatabaseDate(date) },
	});
	return row ? toDto(row) : null;
}

/**
 * Creates a weight entry for a user.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated weight data in kilograms.
 * @returns The created entry.
 */
export async function createWeightEntry(
	userId: string,
	input: CreateWeightInput,
): Promise<WeightEntryDto> {
	const row = await prisma.weightEntry.create({
		data: {
			userId,
			date: toDatabaseDate(input.date),
			weightKg: input.weightKg,
			note: input.note,
		},
	});
	return toDto(row);
}

/**
 * Updates a user's weight entry. Scoped by `id` and `userId`.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated entry data including the entry ID.
 * @returns The updated entry.
 * @throws Error when the entry does not belong to the user.
 */
export async function updateWeightEntry(
	userId: string,
	input: UpdateWeightInput,
): Promise<WeightEntryDto> {
	const result = await prisma.weightEntry.updateMany({
		where: { id: input.id, userId },
		data: {
			date: toDatabaseDate(input.date),
			weightKg: input.weightKg,
			note: input.note,
		},
	});

	if (result.count !== 1) {
		throw new Error("Weight entry not found");
	}

	const row = await prisma.weightEntry.findFirst({
		where: { id: input.id, userId },
	});
	if (!row) {
		throw new Error("Weight entry not found");
	}
	return toDto(row);
}

/**
 * Deletes a user's weight entry. Scoped by `id` and `userId`.
 *
 * @param userId - The authenticated user's ID.
 * @param id - The entry ID.
 * @returns True when a row was deleted.
 */
export async function removeWeightEntry(
	userId: string,
	id: string,
): Promise<boolean> {
	const result = await prisma.weightEntry.deleteMany({
		where: { id, userId },
	});
	return result.count === 1;
}

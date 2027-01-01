import { prisma } from "#/db";
import { AppError } from "#/lib/errors";
import type { Prisma } from "../../../generated/prisma/client.js";
import type { CreateWeightInput, UpdateWeightInput } from "../schemas";

/**
 * Checks whether an error is Prisma's unique-constraint violation.
 *
 * @param error - Any caught value.
 * @returns True for Prisma error code P2002.
 */
function isUniqueViolation(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		error.code === "P2002"
	);
}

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
 * Counts a user's weight entries.
 *
 * @param userId - The authenticated user's ID.
 * @returns The number of entries.
 */
export async function countWeightEntries(userId: string): Promise<number> {
	return prisma.weightEntry.count({ where: { userId } });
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

/** Options controlling optional per-user limits inside a transaction. */
export type WeightWriteOptions = {
	/** Maximum number of entries allowed for the user, checked atomically. */
	maxEntries?: number;
};

/**
 * Locks the owning user row for the rest of the transaction. Serializing
 * writes per user keeps the entry-limit count and bulk-import snapshot
 * consistent under concurrent requests.
 *
 * @param tx - The active transaction client.
 * @param userId - The user whose row to lock.
 */
async function lockUserForWrite(
	tx: Prisma.TransactionClient,
	userId: string,
): Promise<void> {
	await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId} FOR UPDATE`;
}

/**
 * Creates a weight entry for a user. When `maxEntries` is given, the limit is
 * checked in the same transaction as the insert, serialized per user.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated weight data in kilograms.
 * @param options - Optional entry limit.
 * @returns The created entry.
 */
export async function createWeightEntry(
	userId: string,
	input: CreateWeightInput,
	options?: WeightWriteOptions,
): Promise<WeightEntryDto> {
	const create = async (
		client: Pick<typeof prisma, "weightEntry">,
	): Promise<WeightEntryDto> => {
		try {
			const row = await client.weightEntry.create({
				data: {
					userId,
					date: toDatabaseDate(input.date),
					weightKg: input.weightKg,
					note: input.note,
				},
			});
			return toDto(row);
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw new AppError("An entry for this date already exists", "CONFLICT");
			}
			throw error;
		}
	};

	const maxEntries = options?.maxEntries;
	if (maxEntries === undefined) {
		return create(prisma);
	}

	return prisma.$transaction(async (tx) => {
		await lockUserForWrite(tx, userId);
		const count = await tx.weightEntry.count({ where: { userId } });
		if (count >= maxEntries) {
			throw new AppError("Entry limit reached", "CONFLICT");
		}
		return create(tx);
	});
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
	try {
		const result = await prisma.weightEntry.updateMany({
			where: { id: input.id, userId },
			data: {
				date: toDatabaseDate(input.date),
				weightKg: input.weightKg,
				note: input.note,
			},
		});

		if (result.count !== 1) {
			throw new AppError("Not found", "NOT_FOUND");
		}
	} catch (error) {
		if (isUniqueViolation(error)) {
			throw new AppError("An entry for this date already exists", "CONFLICT");
		}
		throw error;
	}

	const row = await prisma.weightEntry.findFirst({
		where: { id: input.id, userId },
	});
	if (!row) {
		throw new AppError("Not found", "NOT_FOUND");
	}
	return toDto(row);
}

/** How a bulk import treats dates that already exist for the user. */
export type BulkImportMode = "skip" | "update";

/**
 * Imports weight entries in one transaction, reporting how many rows were
 * created, skipped, or updated. Existing date handling defaults to skipping.
 *
 * New rows are inserted with `createMany({ skipDuplicates: true })`, which
 * compiles to `INSERT ... ON CONFLICT DO NOTHING`. Catching a unique error
 * inside an interactive PostgreSQL transaction would abort the whole
 * transaction (25P02), so the conflict is resolved by the database instead.
 *
 * @param userId - The authenticated user's ID.
 * @param entries - Validated entries in kilograms.
 * @param mode - Skip existing dates (default) or overwrite them.
 * @param options - Optional entry limit checked atomically in the transaction.
 * @returns Counts for the import summary.
 */
export async function bulkUpsertWeightEntries(
	userId: string,
	entries: CreateWeightInput[],
	mode: BulkImportMode = "skip",
	options?: WeightWriteOptions,
): Promise<{ created: number; skipped: number; updated: number }> {
	const dates = entries.map((entry) => toDatabaseDate(entry.date));
	return prisma.$transaction(async (tx) => {
		await lockUserForWrite(tx, userId);
		const existingRows = await tx.weightEntry.findMany({
			where: { userId, date: { in: dates } },
			select: { date: true },
		});
		const existing = new Set(
			existingRows.map((row) => row.date.toISOString().slice(0, 10)),
		);

		let created = 0;
		let skipped = 0;
		let updated = 0;
		const toCreate: Array<{
			userId: string;
			date: Date;
			weightKg: number;
			note: string | undefined;
		}> = [];

		for (const entry of entries) {
			const date = toDatabaseDate(entry.date);
			if (existing.has(entry.date)) {
				if (mode === "update") {
					const result = await tx.weightEntry.updateMany({
						where: { userId, date },
						data: { weightKg: entry.weightKg, note: entry.note ?? null },
					});
					if (result.count === 1) {
						updated += 1;
					} else {
						skipped += 1;
					}
				} else {
					skipped += 1;
				}
				continue;
			}

			existing.add(entry.date);
			toCreate.push({
				userId,
				date,
				weightKg: entry.weightKg,
				note: entry.note,
			});
		}

		if (options?.maxEntries !== undefined) {
			const count = await tx.weightEntry.count({ where: { userId } });
			if (count + toCreate.length > options.maxEntries) {
				throw new AppError("Entry limit reached", "CONFLICT");
			}
		}

		if (toCreate.length > 0) {
			const result = await tx.weightEntry.createMany({
				data: toCreate,
				skipDuplicates: true,
			});
			created += result.count;
			skipped += toCreate.length - result.count;
		}

		return { created, skipped, updated };
	});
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

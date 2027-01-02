import { prisma } from "#/db";
import { AppError } from "#/lib/errors";
import type { Prisma } from "../../../generated/prisma/client.js";
import type { WeightCursor } from "../pagination";
import type {
	CreateWeightInput,
	ImportMode,
	UpdateWeightInput,
} from "../schemas";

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
export async function lockUserForWrite(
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
 * An `undefined` note keeps the stored note, `null` clears it.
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

/**
 * Time allowed for one import transaction. Replacing runs one update per row,
 * so a full-size import can exceed Prisma's default of five seconds.
 */
const IMPORT_TRANSACTION_TIMEOUT_MS = 60_000;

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
 * @param mode - Skip existing dates (default) or overwrite them. Overwriting
 * keeps the row, so linked photos stay, and keeps the stored note when the
 * imported row has none.
 * @param options - Optional entry limit checked atomically in the transaction.
 * @returns Counts for the import summary.
 */
export async function bulkUpsertWeightEntries(
	userId: string,
	entries: CreateWeightInput[],
	mode: ImportMode = "skip",
	options?: WeightWriteOptions,
): Promise<{ created: number; skipped: number; updated: number }> {
	const dates = entries.map((entry) => toDatabaseDate(entry.date));
	return prisma.$transaction(
		async (tx) => {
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
							// An undefined note leaves the stored one unchanged.
							data: { weightKg: entry.weightKg, note: entry.note },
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
		},
		{ timeout: IMPORT_TRANSACTION_TIMEOUT_MS },
	);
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

/** A weight entry annotated with the chronologically previous entry's weight. */
export type WeightPageItem = WeightEntryDto & {
	previousWeightKg: number | null;
};

/** Options for one page of weight entries. */
export type WeightPageOptions = {
	cursor?: WeightCursor;
	limit: number;
	month?: string;
	order: "asc" | "desc";
};

/** One page of weight entries plus the cursor for the following page. */
export type WeightEntryPage = {
	items: WeightPageItem[];
	nextCursor: WeightCursor | null;
};

/** Options for listing entries in an optional inclusive date range. */
export type WeightRangeOptions = {
	from?: string;
	to?: string;
};

/** Entries in a date range plus the last entry before the range. */
export type WeightRangeResult = {
	entries: WeightEntryDto[];
	anchorBefore: WeightEntryDto | null;
};

/** A single dated weight used in statistics summaries. */
export type WeightStatPoint = {
	date: string;
	weightKg: number;
};

/** Aggregate facts about a user's full weight history. */
export type WeightStats = {
	count: number;
	first: WeightStatPoint | null;
	latest: WeightStatPoint | null;
	min: WeightStatPoint | null;
	max: WeightStatPoint | null;
	dates: string[];
};

/**
 * Converts a UTC date-only column value into a plain `YYYY-MM-DD` string.
 *
 * @param date - Database date at UTC midnight.
 * @returns The plain calendar date.
 */
function toIsoDate(date: Date): string {
	return date.toISOString().slice(0, 10);
}

/**
 * Computes the exclusive `(date, id)` boundary condition for pagination.
 *
 * @param cursor - Last row of the previous page.
 * @param order - Sort direction of the requested page.
 * @returns A Prisma filter selecting rows strictly after the cursor.
 */
function cursorCondition(
	cursor: WeightCursor,
	order: "asc" | "desc",
): Prisma.WeightEntryWhereInput {
	const date = toDatabaseDate(cursor.date);
	if (order === "asc") {
		return {
			OR: [{ date: { gt: date } }, { date, id: { gt: cursor.id } }],
		};
	}
	return {
		OR: [{ date: { lt: date } }, { date, id: { lt: cursor.id } }],
	};
}

/**
 * Resolves the exclusive UTC bounds of a `YYYY-MM` month.
 *
 * @param month - Month in `YYYY-MM` form.
 * @returns Start (inclusive) and next-month start (exclusive).
 */
function monthBounds(month: string): { start: Date; end: Date } {
	const [year, monthIndex] = month.split("-").map(Number);
	return {
		start: new Date(Date.UTC(year, monthIndex - 1, 1)),
		end: new Date(Date.UTC(year, monthIndex, 1)),
	};
}

/**
 * Looks up the weight of the entry strictly before a given row in the user's
 * complete history. This must ignore any month/page filter so the delta on the
 * first row of a filtered view matches the full-history delta.
 *
 * @param userId - The authenticated user's ID.
 * @param cursor - The earliest row of the page.
 * @returns The previous weight in kilograms, or null at the start of history.
 */
async function findPreviousWeight(
	userId: string,
	cursor: WeightCursor,
): Promise<number | null> {
	const row = await prisma.weightEntry.findFirst({
		where: {
			userId,
			AND: [cursorCondition(cursor, "desc")],
		},
		orderBy: [{ date: "desc" }, { id: "desc" }],
		select: { weightKg: true },
	});
	return row ? Number(row.weightKg) : null;
}

/**
 * Lists one cursor-paginated page of a user's weight entries, annotating each
 * row with the chronologically previous weight from the full history.
 *
 * The previous weight is resolved with one extra lookup for the earliest row
 * on the page and then chained in memory; no per-row subquery or full-history
 * load is needed. Ordering uses `date` plus `id` as a deterministic tiebreak.
 *
 * @param userId - The authenticated user's ID.
 * @param options - Cursor, page size, optional month filter, and sort order.
 * @returns The page items and the cursor for the next page, if any.
 */
export async function listWeightEntriesPage(
	userId: string,
	options: WeightPageOptions,
): Promise<WeightEntryPage> {
	const { cursor, limit, month, order } = options;
	const where: Prisma.WeightEntryWhereInput = { userId };
	if (month) {
		const { start, end } = monthBounds(month);
		where.date = { gte: start, lt: end };
	}
	if (cursor) {
		where.AND = cursorCondition(cursor, order);
	}

	// Fetch one extra row to know whether another page exists without a count.
	const rows = await prisma.weightEntry.findMany({
		where,
		orderBy: [{ date: order }, { id: order }],
		take: limit + 1,
	});

	const hasMore = rows.length > limit;
	const pageRows = hasMore ? rows.slice(0, limit) : rows;
	if (pageRows.length === 0) {
		return { items: [], nextCursor: null };
	}

	const items: WeightPageItem[] = pageRows.map((row) => ({
		...toDto(row),
		previousWeightKg: null,
	}));

	// The chronologically earliest row is first for asc and last for desc.
	const earliest = pageRows[order === "asc" ? 0 : pageRows.length - 1];
	let previousWeightKg = await findPreviousWeight(userId, {
		date: toIsoDate(earliest.date),
		id: earliest.id,
	});

	if (order === "asc") {
		for (const item of items) {
			item.previousWeightKg = previousWeightKg;
			previousWeightKg = item.weightKg;
		}
	} else {
		for (let index = items.length - 1; index >= 0; index -= 1) {
			items[index].previousWeightKg = previousWeightKg;
			previousWeightKg = items[index].weightKg;
		}
	}

	const lastRow = pageRows[pageRows.length - 1];
	return {
		items,
		nextCursor: hasMore
			? { date: toIsoDate(lastRow.date), id: lastRow.id }
			: null,
	};
}

/**
 * Lists the distinct `YYYY-MM` months that contain at least one entry for a
 * user, newest first. Aggregated in the database so old histories stay cheap.
 *
 * @param userId - The authenticated user's ID.
 * @returns Distinct months in descending order.
 */
export async function listWeightMonths(userId: string): Promise<string[]> {
	const rows = await prisma.$queryRaw<Array<{ month: string }>>`
		SELECT DISTINCT to_char("date", 'YYYY-MM') AS "month"
		FROM "weight_entry"
		WHERE "userId" = ${userId}
		ORDER BY "month" DESC
	`;
	return rows.map((row) => row.month);
}

/**
 * Lists a user's entries within an optional inclusive date range, ascending by
 * date, together with the last entry strictly before `from` so a chart or
 * delta calculation can connect the range start to prior history.
 *
 * @param userId - The authenticated user's ID.
 * @param options - Optional inclusive `from` and `to` dates.
 * @returns The range entries and the preceding anchor entry, if any.
 */
export async function listWeightEntriesInRange(
	userId: string,
	options: WeightRangeOptions,
): Promise<WeightRangeResult> {
	const where: Prisma.WeightEntryWhereInput = { userId };
	if (options.from || options.to) {
		where.date = {
			...(options.from ? { gte: toDatabaseDate(options.from) } : {}),
			...(options.to ? { lte: toDatabaseDate(options.to) } : {}),
		};
	}

	const [rows, anchor] = await Promise.all([
		prisma.weightEntry.findMany({
			where,
			orderBy: [{ date: "asc" }, { id: "asc" }],
		}),
		options.from
			? prisma.weightEntry.findFirst({
					where: { userId, date: { lt: toDatabaseDate(options.from) } },
					orderBy: [{ date: "desc" }, { id: "desc" }],
				})
			: Promise.resolve(null),
	]);

	return {
		entries: rows.map(toDto),
		anchorBefore: anchor ? toDto(anchor) : null,
	};
}

/**
 * Converts a selected weight row into a statistics point.
 *
 * @param row - Row with date and weight, or null.
 * @returns The point, or null.
 */
function toStatPoint(
	row: { date: Date; weightKg: unknown } | null,
): WeightStatPoint | null {
	return row
		? { date: toIsoDate(row.date), weightKg: Number(row.weightKg) }
		: null;
}

/**
 * Computes aggregate statistics over a user's complete weight history. Uses a
 * database aggregate for count/min/max values and selects only dates for the
 * streak/consistency list so large histories never ship full rows.
 *
 * Ties for min or max resolve to the earliest date, keeping results stable.
 *
 * @param userId - The authenticated user's ID.
 * @returns Counts, boundary points, extreme points, and sorted dates.
 */
export async function getWeightStats(userId: string): Promise<WeightStats> {
	const [aggregate, dateRows] = await Promise.all([
		prisma.weightEntry.aggregate({
			where: { userId },
			_count: { _all: true },
			_min: { weightKg: true },
			_max: { weightKg: true },
		}),
		prisma.weightEntry.findMany({
			where: { userId },
			select: { date: true },
			orderBy: [{ date: "asc" }, { id: "asc" }],
		}),
	]);

	const count = aggregate._count._all;
	const dates = dateRows.map((row) => toIsoDate(row.date));
	const minWeight = aggregate._min.weightKg;
	const maxWeight = aggregate._max.weightKg;

	if (count === 0 || minWeight === null || maxWeight === null) {
		return { count: 0, first: null, latest: null, min: null, max: null, dates };
	}

	const pointSelect = { date: true, weightKg: true } as const;
	const [firstRow, latestRow, minRow, maxRow] = await Promise.all([
		prisma.weightEntry.findFirst({
			where: { userId },
			orderBy: [{ date: "asc" }, { id: "asc" }],
			select: pointSelect,
		}),
		prisma.weightEntry.findFirst({
			where: { userId },
			orderBy: [{ date: "desc" }, { id: "desc" }],
			select: pointSelect,
		}),
		prisma.weightEntry.findFirst({
			where: { userId, weightKg: minWeight },
			orderBy: [{ date: "asc" }, { id: "asc" }],
			select: pointSelect,
		}),
		prisma.weightEntry.findFirst({
			where: { userId, weightKg: maxWeight },
			orderBy: [{ date: "asc" }, { id: "asc" }],
			select: pointSelect,
		}),
	]);

	return {
		count,
		first: toStatPoint(firstRow),
		latest: toStatPoint(latestRow),
		min: toStatPoint(minRow),
		max: toStatPoint(maxRow),
		dates,
	};
}

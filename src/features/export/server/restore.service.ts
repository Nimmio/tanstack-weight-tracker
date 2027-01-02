import { prisma } from "#/db";
import { lockUserForWrite } from "#/features/weights/server/weights.repo";
import { MAX_WEIGHT_ENTRIES_PER_USER } from "#/features/weights/server/weights.service";
import { AppError } from "#/lib/errors";
import type { Prisma } from "../../../generated/prisma/client.js";
import type { Backup, BackupPhoto, RestoreBackupInput } from "../backup-schema";

const RESTORE_TIMEOUT_MS = 30_000;

/** How many records a restore added. */
export type RestoreResult = {
	weights: number;
	measurements: number;
	goals: number;
	/** The backup's current goal was left out because the account has one. */
	keptCurrentGoal: boolean;
	settings: boolean;
	/** Photos to upload from the archive, with the entry to link them to. */
	missingPhotos: Array<{ id: string; weightEntryId: string | null }>;
};

/**
 * Converts a plain date to the UTC midnight stored in date columns.
 *
 * @param iso - Plain calendar date.
 * @returns UTC midnight.
 */
function toDatabaseDate(iso: string): Date {
	return new Date(`${iso}T00:00:00.000Z`);
}

/**
 * Identifies a photo across accounts, where its ID differs.
 *
 * @param photo - Stored photo or photo of a backup.
 * @returns A key from the upload time and the exact file size.
 */
function photoKey(photo: { createdAt: Date | string; sizeBytes: number }) {
	return `${new Date(photo.createdAt).getTime()}:${photo.sizeBytes}`;
}

/**
 * Compares the photos of a backup with the account. Photos that lost their
 * weight entry because it was deleted are linked to the restored one.
 *
 * @param tx - The active transaction client.
 * @param userId - The authenticated user's ID.
 * @param backup - The validated backup.
 * @param restored - The weight entries this restore has added.
 * @returns The photos the account does not have.
 */
async function matchPhotos(
	tx: Prisma.TransactionClient,
	userId: string,
	backup: Backup,
	restored: Array<{ id: string; date: Date }>,
): Promise<RestoreResult["missingPhotos"]> {
	const photos = backup.photos ?? [];
	if (photos.length === 0) return [];

	const dateByOldId = new Map(
		backup.weights.map((entry) => [entry.id, entry.date]),
	);
	const dateOf = (photo: BackupPhoto) =>
		dateByOldId.get(photo.weightEntryId ?? undefined);
	const entries = await tx.weightEntry.findMany({
		where: {
			userId,
			date: {
				in: photos.flatMap((photo) => {
					const date = dateOf(photo);
					return date ? [toDatabaseDate(date)] : [];
				}),
			},
		},
		select: { id: true, date: true },
	});
	const entryIdByDate = new Map(
		entries.map((entry) => [entry.date.toISOString().slice(0, 10), entry.id]),
	);
	const restoredIds = new Set(restored.map((entry) => entry.id));

	const stored = await tx.photo.findMany({
		where: { userId },
		select: { id: true, createdAt: true, sizeBytes: true, weightEntryId: true },
	});
	const storedById = new Map(stored.map((photo) => [photo.id, photo]));
	const storedByKey = new Map(stored.map((photo) => [photoKey(photo), photo]));

	const missing: RestoreResult["missingPhotos"] = [];
	for (const photo of photos) {
		const date = dateOf(photo);
		const weightEntryId = (date && entryIdByDate.get(date)) ?? null;
		const match = storedById.get(photo.id) ?? storedByKey.get(photoKey(photo));
		if (!match) {
			missing.push({ id: photo.id, weightEntryId });
		} else if (
			weightEntryId &&
			!match.weightEntryId &&
			restoredIds.has(weightEntryId)
		) {
			await tx.photo.updateMany({
				where: { id: match.id, userId },
				data: { weightEntryId },
			});
		}
	}
	return missing;
}

/**
 * Adds a backup to the user's account. Only missing records are added: days
 * with an entry, existing goals, and the current goal stay as they are, so the
 * same backup can be restored twice. Everything is saved or nothing is.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated backup and whether to apply its settings.
 * @returns Counts of the added records.
 * @throws AppError with code CONFLICT when the entry limit would be exceeded.
 */
export async function restoreBackupForUser(
	userId: string,
	{ backup, applySettings }: RestoreBackupInput,
): Promise<RestoreResult> {
	return prisma.$transaction(
		async (tx) => {
			await lockUserForWrite(tx, userId);

			const weights = await tx.weightEntry.createManyAndReturn({
				data: backup.weights.map((entry) => ({
					userId,
					date: toDatabaseDate(entry.date),
					weightKg: entry.weightKg,
					note: entry.note || null,
				})),
				skipDuplicates: true,
				select: { id: true, date: true },
			});
			const total = await tx.weightEntry.count({ where: { userId } });
			if (weights.length > 0 && total > MAX_WEIGHT_ENTRIES_PER_USER) {
				throw new AppError("Entry limit reached", "CONFLICT");
			}

			const missingPhotos = await matchPhotos(tx, userId, backup, weights);

			const measurements = await tx.measurement.createMany({
				data: backup.measurements.map((entry) => ({
					userId,
					date: toDatabaseDate(entry.date),
					type: entry.type,
					value: entry.value,
				})),
				skipDuplicates: true,
			});

			// A goal has no natural key; the moment it was set identifies it.
			const storedGoals = await tx.goal.findMany({
				where: { userId },
				select: { createdAt: true, status: true },
			});
			const storedTimes = new Set(
				storedGoals.map((goal) => goal.createdAt.getTime()),
			);
			const hasActive = storedGoals.some((goal) => goal.status === "ACTIVE");
			const missing = backup.goals.filter(
				(goal) => !storedTimes.has(new Date(goal.createdAt).getTime()),
			);
			const addable = missing.filter(
				(goal) => goal.status === "DONE" || !hasActive,
			);
			const goals = await tx.goal.createMany({
				data: addable.map((goal) => ({
					userId,
					targetWeightKg: goal.targetWeightKg,
					startWeightKg: goal.startWeightKg ?? null,
					targetDate: goal.targetDate ? toDatabaseDate(goal.targetDate) : null,
					type: goal.type,
					status: goal.status,
					bandKg: goal.bandKg ?? null,
					createdAt: new Date(goal.createdAt),
					endedAt: goal.endedAt ? new Date(goal.endedAt) : null,
				})),
			});

			const settings = applySettings ? backup.settings : null;
			if (settings) {
				const { heightCm, ...rest } = settings;
				// A backup without a height does not clear the current one.
				const data = heightCm === null ? rest : { ...rest, heightCm };
				await tx.userSettings.upsert({
					where: { userId },
					create: { userId, ...data },
					update: data,
				});
			}

			return {
				weights: weights.length,
				measurements: measurements.count,
				goals: goals.count,
				keptCurrentGoal: addable.length < missing.length,
				settings: settings !== null,
				missingPhotos,
			};
		},
		{ timeout: RESTORE_TIMEOUT_MS },
	);
}

import { prisma } from "#/db";
import { lockUserForWrite } from "#/features/weights/server/weights.repo";
import { MAX_WEIGHT_ENTRIES_PER_USER } from "#/features/weights/server/weights.service";
import { AppError } from "#/lib/errors";
import type { RestoreBackupInput } from "../backup-schema";

const RESTORE_TIMEOUT_MS = 30_000;

/** How many records a restore added. */
export type RestoreResult = {
	weights: number;
	measurements: number;
	goals: number;
	/** The backup's current goal was left out because the account has one. */
	keptCurrentGoal: boolean;
	settings: boolean;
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

			// Deleting an entry unlinks its photos; link those still in the account.
			const newIdByDate = new Map(
				weights.map((entry) => [
					entry.date.toISOString().slice(0, 10),
					entry.id,
				]),
			);
			const dateByOldId = new Map(
				backup.weights.map((entry) => [entry.id, entry.date]),
			);
			for (const photo of backup.photos ?? []) {
				const date = dateByOldId.get(photo.weightEntryId ?? undefined);
				const weightEntryId = date && newIdByDate.get(date);
				if (!weightEntryId) continue;
				await tx.photo.updateMany({
					where: { id: photo.id, userId, weightEntryId: null },
					data: { weightEntryId },
				});
			}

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
			};
		},
		{ timeout: RESTORE_TIMEOUT_MS },
	);
}

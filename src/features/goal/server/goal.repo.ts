import { prisma } from "#/db";
import { lockUserForWrite } from "#/features/weights/server/weights.repo";
import type { GoalType, UpsertGoalInput } from "../schemas";

export type GoalStatus = "ACTIVE" | "DONE";

export type GoalDto = {
	id: string;
	targetWeightKg: number;
	startWeightKg: number | null;
	targetDate: string | null;
	type: GoalType;
	status: GoalStatus;
	bandKg: number | null;
	endedAt: string | null;
	createdAt: string;
	updatedAt: string;
};

/**
 * Converts a Prisma goal row into a serializable DTO.
 *
 * @param row - A goal row.
 * @returns The API representation.
 */
function toDto(row: {
	id: string;
	targetWeightKg: unknown;
	startWeightKg: unknown;
	targetDate: Date | null;
	type: GoalType;
	status: GoalStatus;
	bandKg: unknown;
	endedAt: Date | null;
	createdAt: Date;
	updatedAt: Date;
}): GoalDto {
	return {
		id: row.id,
		targetWeightKg: Number(row.targetWeightKg),
		startWeightKg:
			row.startWeightKg === null ? null : Number(row.startWeightKg),
		targetDate: row.targetDate
			? row.targetDate.toISOString().slice(0, 10)
			: null,
		type: row.type,
		status: row.status,
		bandKg: row.bandKg === null ? null : Number(row.bandKg),
		endedAt: row.endedAt ? row.endedAt.toISOString() : null,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

/**
 * Builds the mutable goal fields from validated input.
 *
 * @param input - Validated goal input.
 * @returns Prisma data fields for create/update.
 */
function goalData(input: UpsertGoalInput) {
	const type = input.type ?? "CUT";
	return {
		targetWeightKg: input.targetWeightKg,
		startWeightKg: input.startWeightKg ?? null,
		targetDate: input.targetDate
			? new Date(`${input.targetDate}T00:00:00.000Z`)
			: null,
		type,
		bandKg: type === "MAINTAIN" ? (input.bandKg ?? 1) : null,
	};
}

/**
 * Reads a user's active goal.
 *
 * @param userId - The authenticated user's ID.
 * @returns The active goal, or null.
 */
export async function getActiveGoal(userId: string): Promise<GoalDto | null> {
	const row = await prisma.goal.findFirst({
		where: { userId, status: "ACTIVE" },
		orderBy: { createdAt: "desc" },
	});
	return row ? toDto(row) : null;
}

/**
 * Backwards-compatible alias for the active goal.
 *
 * @param userId - The authenticated user's ID.
 * @returns The active goal, or null.
 */
export function getGoalForUser(userId: string): Promise<GoalDto | null> {
	return getActiveGoal(userId);
}

/**
 * Lists a user's goals, newest first, including completed phases.
 *
 * @param userId - The authenticated user's ID.
 * @returns All of the user's goals.
 */
export async function listGoalsForUser(userId: string): Promise<GoalDto[]> {
	const rows = await prisma.goal.findMany({
		where: { userId },
		orderBy: { createdAt: "desc" },
	});
	return rows.map(toDto);
}

/**
 * Creates a user's first goal or updates the active goal in place.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated goal data in kilograms.
 * @returns The saved active goal.
 */
export async function upsertGoalForUser(
	userId: string,
	input: UpsertGoalInput,
): Promise<GoalDto> {
	const data = goalData(input);
	return prisma.$transaction(async (tx) => {
		// Requests running side by side would each create an active goal.
		await lockUserForWrite(tx, userId);
		const active = await tx.goal.findFirst({
			where: { userId, status: "ACTIVE" },
		});
		if (active) {
			const row = await tx.goal.update({
				where: { id: active.id },
				data,
			});
			return toDto(row);
		}
		const row = await tx.goal.create({
			data: { userId, ...data, status: "ACTIVE" },
		});
		return toDto(row);
	});
}

/**
 * Marks the current active goal done and creates a new active phase in one
 * transaction. The partial unique index guarantees at most one ACTIVE goal.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated goal data for the new phase.
 * @returns The new active goal.
 */
export async function completeGoalAndStartNew(
	userId: string,
	input: UpsertGoalInput,
): Promise<GoalDto> {
	const data = goalData(input);
	return prisma.$transaction(async (tx) => {
		// Requests running side by side would each create an active goal.
		await lockUserForWrite(tx, userId);
		await tx.goal.updateMany({
			where: { userId, status: "ACTIVE" },
			data: { status: "DONE", endedAt: new Date() },
		});
		const row = await tx.goal.create({
			data: { userId, ...data, status: "ACTIVE" },
		});
		return toDto(row);
	});
}

/**
 * Ends the user's active goal without starting a new phase. The goal stays in
 * the history.
 *
 * @param userId - The authenticated user's ID.
 * @returns Whether an active goal was ended.
 */
export async function endActiveGoalForUser(
	userId: string,
): Promise<{ ended: boolean }> {
	const { count } = await prisma.goal.updateMany({
		where: { userId, status: "ACTIVE" },
		data: { status: "DONE", endedAt: new Date() },
	});
	return { ended: count > 0 };
}

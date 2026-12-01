import { prisma } from "#/db";
import type { UpsertGoalInput } from "../schemas";

export type GoalDto = {
	id: string;
	targetWeightKg: number;
	startWeightKg: number | null;
	targetDate: string | null;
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
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

/**
 * Reads a user's goal.
 *
 * @param userId - The authenticated user's ID.
 * @returns The goal, or null.
 */
export async function getGoalForUser(userId: string): Promise<GoalDto | null> {
	const row = await prisma.goal.findUnique({ where: { userId } });
	return row ? toDto(row) : null;
}

/**
 * Creates or replaces a user's goal. The upsert is scoped by `userId`.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated goal data in kilograms.
 * @returns The saved goal.
 */
export async function upsertGoalForUser(
	userId: string,
	input: UpsertGoalInput,
): Promise<GoalDto> {
	const data = {
		targetWeightKg: input.targetWeightKg,
		startWeightKg: input.startWeightKg ?? null,
		targetDate: input.targetDate
			? new Date(`${input.targetDate}T00:00:00.000Z`)
			: null,
	};

	const row = await prisma.goal.upsert({
		where: { userId },
		update: data,
		create: { userId, ...data },
	});

	return toDto(row);
}

import type { z } from "zod";
import { demoFn, demoFnWithInput } from "#/demo/server-fn";
import { type DemoState, readState, updateState } from "#/demo/store";
import { upsertGoalSchema } from "#/features/goal/schemas";
import type * as real from "#/features/goal/server/goal";
import type { GoalDto } from "#/features/goal/server/goal.repo";

type GoalInput = z.output<typeof upsertGoalSchema>;

function isActive(goal: GoalDto): boolean {
	return goal.status === "ACTIVE";
}

/**
 * Fills in the same defaults as the server.
 *
 * @param input - Validated goal data.
 * @returns The fields to store.
 */
function goalFields(input: GoalInput) {
	const type = input.type ?? "CUT";
	return {
		targetWeightKg: input.targetWeightKg,
		startWeightKg: input.startWeightKg ?? null,
		targetDate: input.targetDate ?? null,
		type,
		bandKg: type === "MAINTAIN" ? (input.bandKg ?? 1) : null,
	};
}

/**
 * Adds an active goal in front of the older ones.
 *
 * @param draft - State to change.
 * @param input - Validated goal data.
 * @returns A copy of the new goal.
 */
function addGoal(draft: DemoState, input: GoalInput): GoalDto {
	const now = new Date().toISOString();
	const goal: GoalDto = {
		id: crypto.randomUUID(),
		...goalFields(input),
		status: "ACTIVE",
		endedAt: null,
		createdAt: now,
		updatedAt: now,
	};
	draft.goals.unshift(goal);
	return { ...goal };
}

/**
 * Moves the active goal to the history.
 *
 * @param draft - State to change.
 * @returns Whether there was an active goal.
 */
function finishActive(draft: DemoState): boolean {
	const active = draft.goals.find(isActive);
	if (!active) return false;
	const now = new Date().toISOString();
	active.status = "DONE";
	active.endedAt = now;
	active.updatedAt = now;
	return true;
}

/** Returns the active goal, or null. */
export const getGoal = demoFn<typeof real.getGoal>(() => {
	const active = readState().goals.find(isActive);
	return active ? { ...active } : null;
});

/** Lists all goals, newest first. */
export const listGoals = demoFn<typeof real.listGoals>(() =>
	structuredClone(readState().goals),
);

/** Changes the active goal or creates the first one. */
export const upsertGoal = demoFnWithInput<typeof real.upsertGoal>()(
	upsertGoalSchema,
	(data) =>
		updateState((draft) => {
			const active = draft.goals.find(isActive);
			if (!active) return addGoal(draft, data);
			Object.assign(active, goalFields(data), {
				updatedAt: new Date().toISOString(),
			});
			return { ...active };
		}),
);

/** Finishes the active goal and starts the next phase. */
export const startNewGoal = demoFnWithInput<typeof real.startNewGoal>()(
	upsertGoalSchema,
	(data) =>
		updateState((draft) => {
			finishActive(draft);
			return addGoal(draft, data);
		}),
);

/** Ends the active goal and keeps it in the history. */
export const endGoal = demoFn<typeof real.endGoal>(() =>
	updateState((draft) => ({ ended: finishActive(draft) })),
);

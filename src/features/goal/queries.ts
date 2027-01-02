import {
	queryOptions,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { authClient } from "#/lib/auth-client";
import type { UpsertGoalInput } from "./schemas";
import {
	endGoal,
	getGoal,
	listGoals,
	startNewGoal,
	upsertGoal,
} from "./server/goal";

/** Query keys include the user ID to keep caches isolated. */
export const goalKeys = {
	all: ["goal"] as const,
	detail: (userId: string) => [...goalKeys.all, userId] as const,
	history: (userId: string) => [...goalKeys.all, userId, "history"] as const,
};

/**
 * Query options for the current user's goal.
 *
 * @param userId - The signed-in user's ID.
 * @returns TanStack Query options.
 */
export function goalQueryOptions(userId: string) {
	return queryOptions({
		queryKey: goalKeys.detail(userId),
		queryFn: () => getGoal(),
		staleTime: 30_000,
	});
}

/**
 * Loads the signed-in user's goal.
 *
 * @returns The goal query.
 */
export function useGoal() {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useQuery({
		...goalQueryOptions(userId ?? "anonymous"),
		enabled: Boolean(userId),
	});
}

/**
 * Creates or replaces the signed-in user's goal.
 *
 * @returns A TanStack mutation.
 */
export function useUpsertGoal() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: (input: UpsertGoalInput) => upsertGoal({ data: input }),
		onSuccess: async (data) => {
			if (userId) {
				queryClient.setQueryData(goalKeys.detail(userId), data);
			}
			await queryClient.invalidateQueries({ queryKey: goalKeys.all });
		},
	});
}

/**
 * Loads the signed-in user's full goal history.
 *
 * @returns The goal list query.
 */
export function useGoals() {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;
	return useQuery({
		queryKey: goalKeys.history(userId ?? "anonymous"),
		queryFn: () => listGoals(),
		enabled: Boolean(userId),
		staleTime: 30_000,
	});
}

/**
 * Completes the active goal and starts a new phase, refreshing caches.
 *
 * @returns A TanStack mutation.
 */
export function useStartNewGoal() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: (input: UpsertGoalInput) => startNewGoal({ data: input }),
		onSuccess: async (data) => {
			if (userId) {
				queryClient.setQueryData(goalKeys.detail(userId), data);
			}
			await queryClient.invalidateQueries({ queryKey: goalKeys.all });
		},
	});
}

/**
 * Ends the active goal. The cached goal is cleared at once so no view keeps
 * showing it, then all goal queries reload.
 *
 * @returns A TanStack mutation.
 */
export function useEndGoal() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: () => endGoal(),
		onSuccess: async () => {
			if (userId) {
				queryClient.setQueryData(goalKeys.detail(userId), null);
			}
			await queryClient.invalidateQueries({ queryKey: goalKeys.all });
		},
	});
}

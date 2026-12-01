import {
	queryOptions,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { authClient } from "#/lib/auth-client";
import type { UpsertGoalInput } from "./schemas";
import { getGoal, upsertGoal } from "./server/goal";

/** Query keys include the user ID to keep caches isolated. */
export const goalKeys = {
	all: ["goal"] as const,
	detail: (userId: string) => [...goalKeys.all, userId] as const,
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

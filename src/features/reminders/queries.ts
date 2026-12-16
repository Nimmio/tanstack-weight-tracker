import {
	queryOptions,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { authClient } from "#/lib/auth-client";
import type { SaveReminderInput } from "./schemas";
import { getReminder, saveReminder } from "./server/reminders";

/** Cache keys include the user ID so data never crosses sessions. */
export const reminderKeys = {
	all: ["reminder"] as const,
	detail: (userId: string) => [...reminderKeys.all, userId] as const,
};

/**
 * Query options for the current user's reminder settings.
 *
 * @param userId - The signed-in user's ID.
 * @returns TanStack Query options.
 */
export function reminderQueryOptions(userId: string) {
	return queryOptions({
		queryKey: reminderKeys.detail(userId),
		queryFn: () => getReminder(),
		staleTime: 60_000,
	});
}

/**
 * Loads the signed-in user's reminder settings.
 *
 * @returns The reminder query.
 */
export function useReminder() {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useQuery({
		...reminderQueryOptions(userId ?? "anonymous"),
		enabled: Boolean(userId),
	});
}

/**
 * Saves the signed-in user's reminder settings and refreshes the cache.
 *
 * @returns A TanStack mutation.
 */
export function useSaveReminder() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: (input: SaveReminderInput) => saveReminder({ data: input }),
		onSuccess: async (data) => {
			if (userId) {
				queryClient.setQueryData(reminderKeys.detail(userId), data);
			}
			await queryClient.invalidateQueries({ queryKey: reminderKeys.all });
		},
	});
}

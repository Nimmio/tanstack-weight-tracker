import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authClient } from "#/lib/auth-client";
import {
	listSessions,
	revokeOtherSessions,
	revokeSession,
} from "./server/account";

/** Cache keys include the user ID so session lists never cross accounts. */
export const sessionsKeys = {
	all: ["sessions"] as const,
	list: (userId: string) => [...sessionsKeys.all, userId] as const,
};

/**
 * Loads the signed-in user's active sessions.
 *
 * @returns The sessions query.
 */
export function useSessions() {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useQuery({
		queryKey: sessionsKeys.list(userId ?? "anonymous"),
		queryFn: () => listSessions(),
		enabled: Boolean(userId),
	});
}

/**
 * Revokes one session and refreshes the session list. Ending the own session
 * skips the reload: it could only fail, and its retries would delay the
 * redirect to the login page.
 *
 * @returns A TanStack mutation.
 */
export function useRevokeSession() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: (id: string) => revokeSession({ data: { id } }),
		onSuccess: async (result) => {
			if (result.current) return;
			await queryClient.invalidateQueries({ queryKey: sessionsKeys.all });
		},
	});
}

/**
 * Revokes every other session for the current user.
 *
 * @returns A TanStack mutation.
 */
export function useRevokeOtherSessions() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: () => revokeOtherSessions(),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: sessionsKeys.all });
		},
	});
}

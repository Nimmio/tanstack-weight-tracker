import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { authClient } from "#/lib/auth-client";

/**
 * Signs the user out and removes every cached query before returning to the
 * login screen. This prevents the next user from seeing stale data.
 *
 * @returns An async sign-out callback.
 */
export function useSignOut() {
	const queryClient = useQueryClient();
	const router = useRouter();

	return async () => {
		await authClient.signOut();
		queryClient.clear();
		await router.invalidate();
		await router.navigate({ to: "/login" });
	};
}

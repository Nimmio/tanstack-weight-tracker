import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { authClient } from "#/lib/auth-client";
import { m } from "#/paraglide/messages";

/**
 * Signs the user out and removes every cached query before returning to the
 * login screen. This prevents the next user from seeing stale data. A failed
 * sign-out keeps the page and says so, because the session is still active.
 *
 * @returns An async sign-out callback.
 */
export function useSignOut() {
	const queryClient = useQueryClient();
	const router = useRouter();

	return async () => {
		try {
			// The client reports HTTP errors in the result and throws network errors.
			const { error } = await authClient.signOut();
			if (error) throw error;
		} catch {
			toast.error(m.unable_sign_out());
			return;
		}
		queryClient.clear();
		await router.invalidate();
		await router.navigate({ to: "/login" });
	};
}

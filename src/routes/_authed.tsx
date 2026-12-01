import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { settingsQueryOptions } from "#/features/settings/queries";
import { getCurrentUser } from "#/lib/session";

export const Route = createFileRoute("/_authed")({
	beforeLoad: async ({ context }) => {
		const user = await getCurrentUser();
		if (!user) {
			throw redirect({ to: "/login" });
		}
		await context.queryClient.ensureQueryData(settingsQueryOptions(user.id));
		return { user };
	},
	component: AuthedLayout,
});

/**
 * Layout for routes that require a signed-in user.
 *
 * @returns The nested route content.
 */
function AuthedLayout() {
	return <Outlet />;
}

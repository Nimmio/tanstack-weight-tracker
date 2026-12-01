import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getCurrentUser } from "#/lib/session";

export const Route = createFileRoute("/_authed")({
	beforeLoad: async () => {
		const user = await getCurrentUser();
		if (!user) {
			throw redirect({ to: "/login" });
		}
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

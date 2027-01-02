import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Takes the place of every route outside the signed-in area. The generated
 * route tree sets the real path.
 */
export const Route = createFileRoute("/login")({
	beforeLoad: () => {
		throw redirect({ to: "/", replace: true });
	},
});

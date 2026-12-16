import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "#/features/dashboard/components/Dashboard";
import { goalQueryOptions } from "#/features/goal/queries";
import { photosQueryOptions } from "#/features/photos/queries";
import { weightsQueryOptions } from "#/features/weights/queries";
import { m } from "#/paraglide/messages";

export const Route = createFileRoute("/_authed/")({
	loader: async ({ context }) => {
		await Promise.all([
			context.queryClient.ensureQueryData(weightsQueryOptions(context.user.id)),
			context.queryClient.ensureQueryData(goalQueryOptions(context.user.id)),
			context.queryClient.ensureQueryData(photosQueryOptions(context.user.id)),
		]);
	},
	head: () => ({ meta: [{ title: m.title_dashboard() }] }),
	component: DashboardPage,
});

/**
 * Dashboard route.
 *
 * @returns The page layout around the dashboard.
 */
function DashboardPage() {
	return (
		<main id="main" className="page-wrap px-4 pb-8 pt-10">
			<Dashboard />
		</main>
	);
}

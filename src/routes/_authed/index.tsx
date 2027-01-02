import { createFileRoute } from "@tanstack/react-router";
import { getAuthConfig } from "#/features/auth/server/config";
import { Dashboard } from "#/features/dashboard/components/Dashboard";
import { recentPhotosQueryOptions } from "#/features/dashboard/hooks/useRecentPhotos";
import { goalQueryOptions } from "#/features/goal/queries";
import { photoDaysQueryOptions } from "#/features/photos/day-queries";
import { weightsQueryOptions } from "#/features/weights/queries";
import { m } from "#/paraglide/messages";

export const Route = createFileRoute("/_authed/")({
	loader: async ({ context: { queryClient, user } }) => {
		// Photo data is secondary: start it early, but never wait for it.
		// `prefetchQuery` swallows errors; the dashboard shows them inline.
		void queryClient.prefetchQuery(photoDaysQueryOptions(user.id));
		void queryClient.prefetchQuery(recentPhotosQueryOptions(user.id));

		// The first paint needs weights and the goal. A failure is left to the
		// dashboard's own error states instead of failing the whole route.
		const [config] = await Promise.allSettled([
			getAuthConfig(),
			queryClient.ensureQueryData(weightsQueryOptions(user.id)),
			queryClient.ensureQueryData(goalQueryOptions(user.id)),
		]);
		return {
			emailConfigured:
				config.status === "fulfilled" && config.value.emailConfigured,
		};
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
	const { emailConfigured } = Route.useLoaderData();

	return (
		<main id="main" className="page-wrap pb-8 pt-6 sm:pt-8">
			<Dashboard emailConfigured={emailConfigured} />
		</main>
	);
}

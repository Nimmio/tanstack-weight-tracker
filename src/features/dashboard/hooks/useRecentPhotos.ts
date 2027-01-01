import { queryOptions, useQuery } from "@tanstack/react-query";
import { listPhotosPage } from "#/features/photos/server/photos";
import { authClient } from "#/lib/auth-client";
import { DASHBOARD_RECENT_PHOTOS_LIMIT, dashboardKeys } from "./keys";

/** One page of recent photos with presigned URLs. */
export type RecentPhotosData = Awaited<ReturnType<typeof listPhotosPage>>;

/**
 * Query options for the newest photos shown in the dashboard strip.
 *
 * @param userId - The signed-in user's ID.
 * @param limit - Number of photos to load.
 * @returns TanStack Query options.
 */
export function recentPhotosQueryOptions(
	userId: string,
	limit: number = DASHBOARD_RECENT_PHOTOS_LIMIT,
) {
	return queryOptions({
		queryKey: dashboardKeys.recentPhotos(userId, limit),
		queryFn: () => listPhotosPage({ data: { limit } }),
		// Presigned GET URLs live for 300s; keep data stale well before they expire.
		staleTime: 2 * 60 * 1000,
	});
}

/**
 * Loads the dashboard's recent photo page.
 *
 * @param limit - Number of photos to load.
 * @returns The recent photos query.
 */
export function useRecentPhotos(limit: number = DASHBOARD_RECENT_PHOTOS_LIMIT) {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useQuery({
		...recentPhotosQueryOptions(userId ?? "anonymous", limit),
		enabled: Boolean(userId),
	});
}

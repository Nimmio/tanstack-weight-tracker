/** Number of photos shown in the dashboard's recent strip. */
export const DASHBOARD_RECENT_PHOTOS_LIMIT = 5;

/**
 * Query keys for dashboard data. They stay under `["photos", userId]` so photo
 * mutations that invalidate this prefix refresh them.
 */
export const dashboardKeys = {
	recentPhotos: (userId: string, limit: number) =>
		["photos", userId, "recent", limit] as const,
};

import { queryOptions, useQuery } from "@tanstack/react-query";
import { authClient } from "#/lib/auth-client";
import { listPhotoDays, listPhotosForDay } from "./server/photos";

/** Presigned URLs live for 5 minutes; refresh and drop them well before. */
const DAY_PHOTOS_MAX_AGE_MS = 2 * 60 * 1000;

/**
 * Re-signs an open day so its links to the originals keep working. Together
 * with the maximum cache age this stays below the 5-minute URL lifetime.
 */
const DAY_PHOTOS_REFRESH_MS = 2.5 * 60 * 1000;

/**
 * Query keys for day-based photo data. They stay under `["photos", userId]` so
 * photo mutations that invalidate this prefix refresh them.
 */
export const photoDayKeys = {
	days: (userId: string) => ["photos", userId, "days"] as const,
	day: (userId: string, date: string) =>
		["photos", userId, "day", date] as const,
};

/**
 * Query options for the days that have photos, without any URLs.
 *
 * @param userId - The signed-in user's ID.
 * @returns TanStack Query options.
 */
export function photoDaysQueryOptions(userId: string) {
	return queryOptions({
		queryKey: photoDayKeys.days(userId),
		queryFn: () => listPhotoDays(),
		staleTime: 30_000,
	});
}

/**
 * Query options for all photos of one day with presigned URLs.
 *
 * @param userId - The signed-in user's ID.
 * @param date - Plain `YYYY-MM-DD` date.
 * @returns TanStack Query options.
 */
export function photosForDayQueryOptions(userId: string, date: string) {
	return queryOptions({
		queryKey: photoDayKeys.day(userId, date),
		queryFn: () => listPhotosForDay({ data: { date } }),
		staleTime: DAY_PHOTOS_MAX_AGE_MS,
		// Drop closed days early so reopening does not show expired URLs.
		gcTime: DAY_PHOTOS_MAX_AGE_MS,
	});
}

/**
 * Loads photo counts per day for chart markers.
 *
 * @returns The photo days query.
 */
export function usePhotoDays() {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useQuery({
		...photoDaysQueryOptions(userId ?? "anonymous"),
		enabled: Boolean(userId),
	});
}

/**
 * Loads all photos of one day.
 *
 * @param date - Plain `YYYY-MM-DD` date.
 * @returns The day's photos query.
 */
export function usePhotosForDay(date: string) {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useQuery({
		...photosForDayQueryOptions(userId ?? "anonymous", date),
		enabled: Boolean(userId),
		refetchInterval: DAY_PHOTOS_REFRESH_MS,
	});
}

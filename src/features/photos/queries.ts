import {
	type InfiniteData,
	infiniteQueryOptions,
	queryOptions,
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { authClient } from "#/lib/auth-client";
import { isPhotoNotFoundError } from "./hooks/photo-not-found";
import type { PhotoAngleFilter, UpdatePhotoDateInput } from "./schemas";
import {
	getPhoto,
	listPhotoPickerOptions,
	listPhotosPage,
	removePhoto,
	updatePhotoDate,
} from "./server/photos";
import type { PhotoPage, PhotoPickerOption } from "./server/photos.service";

/** URL lifetime of presigned photo links; keep cached data fresh well before. */
const PHOTO_URL_STALE_TIME_MS = 2 * 60 * 1000;

/** Server-side filter for a paginated photo list. */
export type PhotosPageFilter = {
	angle?: PhotoAngleFilter;
};

/**
 * Drops undefined filter fields so equivalent filters share one cache entry.
 *
 * @param filter - Filter passed by a caller.
 * @returns A canonical filter object for query keys and requests.
 */
function normalizePageFilter(filter: PhotosPageFilter): PhotosPageFilter {
	return filter.angle ? { angle: filter.angle } : {};
}

/** Photo query keys include the user ID. */
export const photosKeys = {
	all: ["photos"] as const,
	list: (userId: string) => [...photosKeys.all, userId] as const,
	/** Prefix for the paginated lists of every filter. */
	pages: (userId: string) => [...photosKeys.list(userId), "page"] as const,
	page: (userId: string, filter: PhotosPageFilter = {}) =>
		[...photosKeys.pages(userId), normalizePageFilter(filter)] as const,
	picker: (userId: string) => [...photosKeys.list(userId), "picker"] as const,
	single: (userId: string, id: string) =>
		[...photosKeys.list(userId), "photo", id] as const,
};

/**
 * Infinite query options for the paginated photo gallery.
 *
 * A refetch requests every loaded page one after another, and each new
 * signature changes the image URLs, so the browser downloads all visible
 * thumbnails again. Focus and reconnect therefore do not refetch; images whose
 * URL has expired ask for fresh URLs themselves (see `usePhotoUrlRecovery`).
 * Returning to the page with stale data and mutations still refetch.
 *
 * @param userId - The signed-in user's ID.
 * @param filter - Optional server-side angle filter.
 * @returns Infinite query options starting at the first page.
 */
export function photosPageQueryOptions(
	userId: string,
	filter: PhotosPageFilter = {},
) {
	const normalized = normalizePageFilter(filter);
	return infiniteQueryOptions({
		queryKey: photosKeys.page(userId, normalized),
		queryFn: ({ pageParam }) =>
			listPhotosPage({
				data: {
					cursor: pageParam ?? undefined,
					angle: normalized.angle,
				},
			}),
		initialPageParam: null as string | null,
		getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
		staleTime: PHOTO_URL_STALE_TIME_MS,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
	});
}

/**
 * Query options for lightweight compare picker options (no presigned URLs).
 *
 * @param userId - The signed-in user's ID.
 * @returns Query options for the picker list.
 */
export function photosPickerQueryOptions(userId: string) {
	return queryOptions({
		queryKey: photosKeys.picker(userId),
		queryFn: () => listPhotoPickerOptions(),
		staleTime: 30_000,
	});
}

/**
 * Query options for a single photo with a fresh presigned URL. A deleted photo
 * fails at once instead of being retried. Focus does not refetch because a new
 * URL downloads the full-size image again; expired URLs recover on image error.
 *
 * @param userId - The signed-in user's ID.
 * @param id - The photo ID.
 * @returns Query options keyed by photo ID.
 */
export function photoQueryOptions(userId: string, id: string) {
	return queryOptions({
		queryKey: photosKeys.single(userId, id),
		queryFn: () => getPhoto({ data: { id } }),
		staleTime: PHOTO_URL_STALE_TIME_MS,
		refetchOnWindowFocus: false,
		retry: (failureCount, error) =>
			!isPhotoNotFoundError(error) && failureCount < 3,
	});
}

/**
 * Loads photos one page at a time, filtered on the server.
 *
 * @param filter - Optional server-side angle filter.
 * @returns The infinite photos query.
 */
export function usePhotosPage(filter: PhotosPageFilter = {}) {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useInfiniteQuery({
		...photosPageQueryOptions(userId ?? "anonymous", filter),
		enabled: Boolean(userId),
	});
}

/**
 * Loads lightweight photo metadata for compare pickers without URLs.
 *
 * @returns The picker options query.
 */
export function usePhotoPickerOptions() {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useQuery({
		...photosPickerQueryOptions(userId ?? "anonymous"),
		enabled: Boolean(userId),
	});
}

/**
 * Loads one photo with a fresh presigned URL when an ID is selected.
 *
 * @param id - The photo ID, or null/undefined when inactive.
 * @returns The single photo query.
 */
export function usePhoto(id: string | null | undefined) {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useQuery({
		...photoQueryOptions(userId ?? "anonymous", id ?? ""),
		enabled: Boolean(userId && id),
	});
}

/**
 * Changes a photo's date and refreshes all photo queries for the user.
 *
 * @returns A TanStack mutation.
 */
export function useUpdatePhotoDate() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: (input: UpdatePhotoDateInput) =>
			updatePhotoDate({ data: input }),
		onSuccess: async () => {
			if (userId) {
				// Prefix match refreshes the pages, picker options, and single entries.
				await queryClient.invalidateQueries({
					queryKey: photosKeys.list(userId),
					exact: false,
				});
			}
		},
	});
}

/**
 * Deletes a photo and refreshes all photo queries for the user. The photo is
 * dropped from the cached pages and picker options right away, so the UI does
 * not wait until every loaded page has been fetched again.
 *
 * @returns A TanStack mutation.
 */
export function useRemovePhoto() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user?.id;

	return useMutation({
		mutationFn: (id: string) => removePhoto({ data: { id } }),
		onSuccess: (_result, id) => {
			if (!userId) return;
			queryClient.setQueriesData<InfiniteData<PhotoPage, string | null>>(
				{ queryKey: photosKeys.pages(userId) },
				(data) =>
					data && {
						...data,
						pages: data.pages.map((page) => ({
							...page,
							items: page.items.filter((photo) => photo.id !== id),
						})),
					},
			);
			queryClient.setQueryData<PhotoPickerOption[]>(
				photosKeys.picker(userId),
				(options) => options?.filter((option) => option.id !== id),
			);
			queryClient.removeQueries({ queryKey: photosKeys.single(userId, id) });
			// Prefix match refreshes the pages, picker options, and single entries.
			void queryClient.invalidateQueries({ queryKey: photosKeys.list(userId) });
		},
	});
}

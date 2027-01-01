import {
	queryOptions,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { authClient } from "#/lib/auth-client";
import type { UpdatePhotoDateInput } from "./schemas";
import { listPhotos, removePhoto, updatePhotoDate } from "./server/photos";

/** Photo query keys include the user ID. */
export const photosKeys = {
	all: ["photos"] as const,
	list: (userId: string) => [...photosKeys.all, userId] as const,
};

/**
 * Query options for the current user's photos.
 *
 * @param userId - The signed-in user's ID.
 * @returns Query options with a stale time shorter than the URL expiry.
 */
export function photosQueryOptions(userId: string) {
	return queryOptions({
		queryKey: photosKeys.list(userId),
		queryFn: () => listPhotos(),
		// Presigned GET URLs live for 300s; keep data stale well before they expire.
		staleTime: 2 * 60 * 1000,
	});
}

/**
 * Loads the signed-in user's photos with presigned URLs.
 *
 * @returns The photos query.
 */
export function usePhotos() {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useQuery({
		...photosQueryOptions(userId ?? "anonymous"),
		enabled: Boolean(userId),
	});
}

/**
 * Changes a photo's date and refreshes the gallery.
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
				await queryClient.invalidateQueries({
					queryKey: photosKeys.list(userId),
				});
			}
		},
	});
}

/**
 * Deletes a photo and refreshes the gallery.
 *
 * @returns A TanStack mutation.
 */
export function useRemovePhoto() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user?.id;

	return useMutation({
		mutationFn: (id: string) => removePhoto({ data: { id } }),
		onSuccess: async () => {
			if (userId) {
				await queryClient.invalidateQueries({
					queryKey: photosKeys.list(userId),
				});
			}
		},
	});
}

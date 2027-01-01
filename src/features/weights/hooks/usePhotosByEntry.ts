import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { photosPickerQueryOptions } from "#/features/photos/queries";
import type { PhotoPickerOption } from "#/features/photos/server/photos.service";
import { authClient } from "#/lib/auth-client";

/**
 * Collects the photos linked to one weight entry.
 *
 * @param options - Photo picker options.
 * @param entryId - The weight entry ID.
 * @returns IDs of the linked photos.
 */
export function photoIdsForEntry(
	options: ReadonlyArray<Pick<PhotoPickerOption, "id" | "weightEntryId">>,
	entryId: string,
): string[] {
	return options
		.filter((option) => option.weightEntryId === entryId)
		.map((option) => option.id);
}

/**
 * Looks up which photos are linked to a weight entry using the lightweight
 * picker query (no presigned URLs). The query is loaded in advance, so lookups
 * are normally answered from the cache. While it is still loading, was
 * invalidated, or failed, the lookup waits for the server and rejects when the
 * links remain unknown; it never reports "no photos" without knowing.
 *
 * @returns A function that resolves to the linked photo IDs of an entry.
 */
export function usePhotosByEntry(): (entryId: string) => Promise<string[]> {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	useQuery({
		...photosPickerQueryOptions(userId ?? "anonymous"),
		enabled: Boolean(userId),
	});

	return useCallback(
		async (entryId: string) => {
			if (!userId) throw new Error("Missing session");
			const options = photosPickerQueryOptions(userId);
			const state = queryClient.getQueryState(options.queryKey);
			const photos =
				state?.data && !state.isInvalidated
					? state.data
					: await queryClient.fetchQuery({ ...options, staleTime: 0 });
			return photoIdsForEntry(photos, entryId);
		},
		[queryClient, userId],
	);
}

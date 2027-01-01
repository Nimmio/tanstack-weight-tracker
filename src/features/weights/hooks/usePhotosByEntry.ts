import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { listPhotoPickerOptions } from "#/features/photos/server/photos";
import type { PhotoPickerOption } from "#/features/photos/server/photos.service";
import { authClient } from "#/lib/auth-client";

/** Photo query key shared with the picker client stream to reuse its cache. */
export function photosByEntryKey(userId: string) {
	return ["photos", userId, "picker"] as const;
}

/**
 * Groups lightweight photo options by their linked weight entry.
 *
 * @param options - Photo picker options.
 * @returns Map from weight entry id to the linked photo IDs.
 */
export function groupPhotoIdsByEntry(
	options: ReadonlyArray<Pick<PhotoPickerOption, "id" | "weightEntryId">>,
): Map<string, string[]> {
	const byEntry = new Map<string, string[]>();
	for (const option of options) {
		if (!option.weightEntryId) continue;
		const existing = byEntry.get(option.weightEntryId);
		if (existing) {
			existing.push(option.id);
		} else {
			byEntry.set(option.weightEntryId, [option.id]);
		}
	}
	return byEntry;
}

/**
 * Loads which photos are linked to each weight entry using the lightweight
 * picker query (no presigned URLs) instead of the full photo list.
 *
 * @returns Map from weight entry id to linked photo IDs.
 */
export function usePhotosByEntry(): Map<string, string[]> {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	const query = useQuery({
		queryKey: photosByEntryKey(userId ?? "anonymous"),
		queryFn: () => listPhotoPickerOptions(),
		enabled: Boolean(userId),
		staleTime: 30_000,
	});

	return useMemo(() => groupPhotoIdsByEntry(query.data ?? []), [query.data]);
}

import { useEffect, useState } from "react";
import { usePhoto } from "../queries";
import type { PhotoWithUrl } from "../server/photos.service";
import { isPhotoNotFoundError } from "./photo-not-found";

type PhotoSelectionOptions = {
	/** True while the server has photos beyond the loaded pages. */
	hasMore: boolean;
	/** Whether a photo belongs to the active filter. */
	matchesFilter: (photo: PhotoWithUrl) => boolean;
};

/**
 * Keeps the lightbox selection by photo ID rather than list index so refetches
 * that reorder or filter the photos keep the same photo open. When the
 * selected photo leaves the list, the selection is cleared to close the
 * lightbox instead of showing a different photo.
 *
 * With unloaded pages, a missing photo may only have moved behind the last
 * loaded page (for example after changing its date). It is then loaded on its
 * own and stays open unless it was deleted or no longer matches the filter.
 *
 * @param photos - The loaded photos of the active filter.
 * @param options - Pagination state and the filter predicate.
 * @returns The selected photo ID, a setter, and the selected photo when it is
 * outside the loaded pages.
 */
export function usePhotoSelection(
	photos: PhotoWithUrl[],
	{ hasMore, matchesFilter }: PhotoSelectionOptions,
) {
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [lastSeen, setLastSeen] = useState<PhotoWithUrl | null>(null);
	const listed =
		selectedId === null
			? undefined
			: photos.find((photo) => photo.id === selectedId);
	if (listed && listed !== lastSeen) setLastSeen(listed);

	const isMissing = selectedId !== null && !listed;
	const detachedId = isMissing && hasMore ? selectedId : null;
	const detached = usePhoto(detachedId);
	const isGone =
		isMissing &&
		(!hasMore ||
			isPhotoNotFoundError(detached.error) ||
			(detached.data !== undefined &&
				!detached.isFetching &&
				!matchesFilter(detached.data)));

	useEffect(() => {
		if (isGone) setSelectedId(null);
	}, [isGone]);

	const detachedPhoto =
		detachedId === null
			? null
			: (detached.data ?? (lastSeen?.id === detachedId ? lastSeen : null));

	return { selectedId, setSelectedId, detachedPhoto };
}

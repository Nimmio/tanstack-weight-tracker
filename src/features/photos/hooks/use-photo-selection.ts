import { useEffect, useState } from "react";

/**
 * Keeps the lightbox selection by photo ID rather than list index so refetches
 * that reorder or filter the photos keep the same photo open. When the
 * selected photo leaves the list, the selection is cleared to close the
 * lightbox instead of showing a different photo.
 *
 * @param photos - The currently filtered photos.
 * @returns The selected photo ID, its derived index, and a setter.
 */
export function usePhotoSelection(photos: Array<{ id: string }>) {
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const index =
		selectedId === null
			? -1
			: photos.findIndex((photo) => photo.id === selectedId);

	useEffect(() => {
		if (selectedId !== null && index === -1) {
			setSelectedId(null);
		}
	}, [selectedId, index]);

	return {
		selectedId,
		setSelectedId,
		index: index === -1 ? null : index,
	};
}

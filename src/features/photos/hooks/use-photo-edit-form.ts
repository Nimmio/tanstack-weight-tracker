import { useCallback, useEffect, useRef, useState } from "react";
import type { PhotoAngle } from "../schemas";

export type AngleValue = "NONE" | PhotoAngle;

type EditablePhoto = {
	id: string;
	takenOn: string;
	angle?: PhotoAngle | null;
	note?: string | null;
};

/**
 * Owns the lightbox edit form state. Fields are reset only when the selected
 * photo identity changes, never when the query refetches the same photo with
 * fresh signed URLs. While editing, the current input is left untouched.
 *
 * @param photo - The currently selected photo, or null when closed.
 * @returns The edit form state, setters, and edit-mode controls.
 */
export function usePhotoEditForm(photo: EditablePhoto | null) {
	const photoId = photo?.id ?? null;
	const photoIdRef = useRef<string | null>(photoId);
	const [editing, setEditing] = useState(false);
	const [dateValue, setDateValue] = useState(photo?.takenOn ?? "");
	const [angleValue, setAngleValue] = useState<AngleValue>(
		photo?.angle ?? "NONE",
	);
	const [noteValue, setNoteValue] = useState(photo?.note ?? "");

	// Track only the photo ID. A new `photos` array from a refetch must not
	// overwrite what the user is typing.
	useEffect(() => {
		if (photoId === photoIdRef.current) return;
		photoIdRef.current = photoId;
		setEditing(false);
		if (photo) {
			setDateValue(photo.takenOn);
			setAngleValue(photo.angle ?? "NONE");
			setNoteValue(photo.note ?? "");
		} else {
			setDateValue("");
			setAngleValue("NONE");
			setNoteValue("");
		}
	}, [photoId, photo]);

	const startEditing = useCallback(() => {
		if (!photo) return;
		setDateValue(photo.takenOn);
		setAngleValue(photo.angle ?? "NONE");
		setNoteValue(photo.note ?? "");
		setEditing(true);
	}, [photo]);

	const stopEditing = useCallback(() => {
		setEditing(false);
	}, []);

	return {
		editing,
		dateValue,
		angleValue,
		noteValue,
		setDateValue,
		setAngleValue,
		setNoteValue,
		startEditing,
		stopEditing,
	};
}

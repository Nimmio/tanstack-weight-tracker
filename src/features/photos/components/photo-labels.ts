import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";
import type { PhotoAngle } from "../schemas";

/**
 * Returns the localized label for a photo angle, or "Untagged" when null.
 *
 * @param angle - Photo angle or null.
 * @returns Display label.
 */
export function angleLabel(angle: PhotoAngle | null | undefined): string {
	if (angle === "FRONT") return m.photo_angle_front();
	if (angle === "SIDE") return m.photo_angle_side();
	if (angle === "BACK") return m.photo_angle_back();
	return m.photo_angle_untagged();
}

/**
 * Builds the option label used in the compare selects: the localized date plus
 * the angle so two photos from the same day stay distinguishable.
 *
 * @param photo - Photo date and optional angle.
 * @returns A string such as "Jan 2, 2027 · Front".
 */
export function photoOptionLabel(photo: {
	takenOn: string;
	angle?: PhotoAngle | null;
}): string {
	return `${formatDate(photo.takenOn, "medium")} · ${angleLabel(photo.angle)}`;
}

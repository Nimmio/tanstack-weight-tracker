/**
 * Picks the image URL for small previews (grids, strips, pickers).
 *
 * Falls back to the full-size URL so photos without a generated thumbnail
 * (older uploads before the backfill, or HEIC we could not decode) still render.
 *
 * @param photo - A photo with a full-size URL and an optional thumbnail URL.
 * @returns The thumbnail URL when present, otherwise the original URL.
 */
export function photoThumbSrc(photo: {
	url: string;
	thumbUrl?: string | null;
}): string {
	return photo.thumbUrl ?? photo.url;
}

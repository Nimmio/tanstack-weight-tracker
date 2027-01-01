import { isAppError } from "#/lib/errors";

/**
 * Checks whether a photo request failed because the photo no longer exists.
 *
 * @param error - Any caught query error.
 * @returns True when the server reported the photo as missing.
 */
export function isPhotoNotFoundError(error: unknown): boolean {
	return isAppError(error) && error.code === "NOT_FOUND";
}

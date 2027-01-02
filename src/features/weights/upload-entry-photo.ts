import { toast } from "sonner";
import { preparePhoto, storePhoto } from "#/features/photos/upload-photo";
import { isAppError } from "#/lib/errors";
import { safeErrorReason } from "#/lib/safe-errors";
import { m } from "#/paraglide/messages";

/** Enlarges the tap area of the 20 px close button to 40 px. */
const CLOSE_TAP_AREA = "after:absolute after:-inset-2.5";

/**
 * Uploads a photo for a saved entry and reports progress and failure as toasts.
 * A failure stays until the user closes or retries it. Never rejects.
 *
 * @param input - The chosen file, its date, and the saved weight entry.
 * @param onUploaded - Reloads the photo lists. A failure there is ignored,
 * because the photo is already stored.
 */
export function uploadEntryPhoto(
	input: { file: File; takenOn: string; weightEntryId: string },
	onUploaded: () => Promise<unknown>,
): Promise<void> {
	const { file, takenOn } = input;
	let weightEntryId: string | null = input.weightEntryId;
	// Both stay the same for a retry, so the server recognizes a photo it has
	// already stored and does not add it twice.
	const createdAt = new Date().toISOString();
	let prepared: File | undefined;

	const attempt = async (): Promise<void> => {
		// A new toast each time: Sonner removes the one whose action was tapped.
		const id = toast.loading(m.photo_uploading());
		try {
			prepared ??= await preparePhoto(file);
			try {
				await storePhoto(prepared, { takenOn, weightEntryId, createdAt });
			} catch (error) {
				if (!isAppError(error) || error.code !== "NOT_FOUND") throw error;
				// The entry was deleted meanwhile: keep the photo on its day.
				weightEntryId = null;
				await storePhoto(prepared, { takenOn, weightEntryId, createdAt });
			}
		} catch (error) {
			const reason = safeErrorReason(error);
			toast.error(
				reason
					? m.weight_photo_failed({ message: reason })
					: m.weight_photo_failed_generic(),
				{
					id,
					duration: Number.POSITIVE_INFINITY,
					closeButton: true,
					classNames: { closeButton: CLOSE_TAP_AREA },
					action: { label: m.retry(), onClick: () => void attempt() },
				},
			);
			return;
		}
		toast.success(m.photo_uploaded(), { id });
		try {
			await onUploaded();
		} catch {
			// The lists reload on their next visit.
		}
	};

	return attempt();
}

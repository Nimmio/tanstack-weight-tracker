import { useMutation, useQueryClient } from "@tanstack/react-query";
import { goalKeys } from "#/features/goal/queries";
import { measurementsKeys } from "#/features/measurements/queries";
import { photosKeys } from "#/features/photos/queries";
import { settingsKeys } from "#/features/settings/queries";
import { weightsKeys } from "#/features/weights/queries";
import type { RestoreBackupInput } from "./backup-schema";
import { restorePhotos } from "./restore-photos";
import { restoreBackup } from "./server/restore";

type RestoreInput = RestoreBackupInput & {
	/** The archive the backup was read from. */
	file: Blob;
	/** Called while photos are uploaded. */
	onPhotoProgress: (done: number, total: number) => void;
};

/**
 * Restores a backup, uploads its missing photos, and refreshes everything it
 * can change.
 *
 * @returns A TanStack mutation.
 */
export function useRestoreBackup() {
	const queryClient = useQueryClient();
	const refresh = (groups: Array<{ all: readonly string[] }>) =>
		Promise.all(
			groups.map((keys) =>
				queryClient.invalidateQueries({ queryKey: keys.all }),
			),
		);

	return useMutation({
		mutationFn: async ({
			file,
			onPhotoProgress,
			backup,
			applySettings,
		}: RestoreInput) => {
			const result = await restoreBackup({ data: { backup, applySettings } });
			const { missingPhotos } = result;
			// Entries are visible right away, even while many photos follow.
			await refresh([weightsKeys, goalKeys, measurementsKeys, settingsKeys]);
			const photos = await restorePhotos(file, backup, missingPhotos, (done) =>
				onPhotoProgress(done, missingPhotos.length),
			);
			return { ...result, photos };
		},
		onSuccess: () => refresh([photosKeys, weightsKeys]),
	});
}

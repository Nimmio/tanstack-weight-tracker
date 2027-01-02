import { useMutation, useQueryClient } from "@tanstack/react-query";
import { goalKeys } from "#/features/goal/queries";
import { measurementsKeys } from "#/features/measurements/queries";
import { settingsKeys } from "#/features/settings/queries";
import { weightsKeys } from "#/features/weights/queries";
import type { RestoreBackupInput } from "./backup-schema";
import { restoreBackup } from "./server/restore";

/**
 * Restores a backup and refreshes everything it can change.
 *
 * @returns A TanStack mutation.
 */
export function useRestoreBackup() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: (input: RestoreBackupInput) => restoreBackup({ data: input }),
		onSuccess: () =>
			Promise.all(
				[weightsKeys, goalKeys, measurementsKeys, settingsKeys].map((keys) =>
					queryClient.invalidateQueries({ queryKey: keys.all }),
				),
			),
	});
}

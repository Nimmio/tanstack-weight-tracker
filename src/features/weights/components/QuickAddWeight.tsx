import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { ResponsiveDialog } from "#/components/ResponsiveDialog";
import { photosKeys } from "#/features/photos/queries";
import { uploadPhotoFile } from "#/features/photos/upload-photo";
import { useWeightUnit } from "#/features/settings/queries";
import { authClient } from "#/lib/auth-client";
import { isAppError } from "#/lib/errors";
import { safeErrorReason } from "#/lib/safe-errors";
import { m } from "#/paraglide/messages";
import { showLostWeight } from "../lost-weight";
import {
	useCreateWeight,
	useUpdateWeight,
	useWeights,
	weightsKeys,
} from "../queries";
import { WeightForm, type WeightFormValues } from "./WeightForm";

export type QuickAddWeightProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
};

/**
 * Quick-add flow. Uses a dialog on desktop and a drawer on mobile, and
 * replaces the entry when the chosen date already has one.
 *
 * @param props.open - Whether the flow is visible.
 * @param props.onOpenChange - Called when the flow opens or closes.
 * @returns The quick-add modal content.
 */
export function QuickAddWeight({ open, onOpenChange }: QuickAddWeightProps) {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const unit = useWeightUnit();
	const entries = useWeights().data ?? [];
	const createWeight = useCreateWeight();
	const updateWeight = useUpdateWeight();
	const isSubmitting = createWeight.isPending || updateWeight.isPending;
	// Counts closed dialogs: an entry that waited offline must not close a
	// dialog the user has opened again in the meantime.
	const closedCount = useRef(0);

	useEffect(
		() => () => {
			closedCount.current += 1;
		},
		[],
	);

	const handleOpenChange = (next: boolean) => {
		if (!next) closedCount.current += 1;
		onOpenChange(next);
	};

	const uploadPhotoWithRetry = async (
		file: File,
		takenOn: string,
		weightEntryId: string,
	) => {
		try {
			await uploadPhotoFile({ file, takenOn, weightEntryId });
			if (session?.user.id) {
				await queryClient.invalidateQueries({
					queryKey: photosKeys.list(session.user.id),
				});
			}
		} catch (error) {
			const reason = safeErrorReason(error);
			toast.error(
				reason
					? m.weight_photo_failed({ message: reason })
					: m.weight_photo_failed_generic(),
				{
					action: {
						label: m.retry(),
						onClick: () => {
							void uploadPhotoWithRetry(file, takenOn, weightEntryId);
						},
					},
				},
			);
		}
	};

	const handleSubmit = async (values: WeightFormValues) => {
		const { photoFile, ...entryValues } = values;
		const existing = entries.find((entry) => entry.date === entryValues.date);
		const closedBefore = closedCount.current;

		// An omitted note stays undefined, which keeps the entry's stored note.
		const saved = await (existing
			? updateWeight.mutateAsync({ id: existing.id, ...entryValues })
			: createWeight.mutateAsync(entryValues).catch(async (error) => {
					// Another device logged this day: reload so the form offers to
					// replace that entry.
					if (
						isAppError(error) &&
						error.code === "CONFLICT" &&
						session?.user.id
					) {
						await queryClient.invalidateQueries({
							queryKey: weightsKeys.list(session.user.id),
						});
					}
					throw error;
				})
		).catch((error) => {
			// The form that would show the error is gone.
			if (closedCount.current !== closedBefore) {
				showLostWeight(error, entryValues, unit);
			}
			throw error;
		});
		toast.success(existing ? m.weight_updated() : m.weight_added());
		if (closedCount.current === closedBefore) handleOpenChange(false);
		if (photoFile) {
			await uploadPhotoWithRetry(photoFile, entryValues.date, saved.id);
		}
	};

	return (
		<ResponsiveDialog
			open={open}
			onOpenChange={handleOpenChange}
			title={m.add_weight()}
			description={m.add_weight_description()}
		>
			<WeightForm
				unit={unit}
				enablePhoto
				isSubmitting={isSubmitting}
				isPaused={createWeight.isPaused || updateWeight.isPaused}
				defaultWeightKg={entries[0]?.weightKg}
				existingEntries={entries}
				comparisonEntries={entries}
				onSubmit={handleSubmit}
				onCancel={() => handleOpenChange(false)}
			/>
		</ResponsiveDialog>
	);
}

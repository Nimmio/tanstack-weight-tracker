import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ResponsiveDialog } from "#/components/ResponsiveDialog";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { photosKeys } from "#/features/photos/queries";
import { uploadPhotoFile } from "#/features/photos/upload-photo";
import { useWeightUnit } from "#/features/settings/queries";
import { useFocusReturn } from "#/hooks/use-focus-return";
import { authClient } from "#/lib/auth-client";
import { m } from "#/paraglide/messages";
import { useCreateWeight, useUpdateWeight, useWeights } from "../queries";
import { WeightForm, type WeightFormValues } from "./WeightForm";

export type QuickAddWeightProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
};

/**
 * Quick-add flow. Uses a dialog on desktop and a drawer on mobile, and asks
 * before replacing an entry that already exists for the chosen date.
 *
 * @param props.open - Whether the flow is visible.
 * @param props.onOpenChange - Called when the flow opens or closes.
 * @returns The quick-add modal content.
 */
export function QuickAddWeight({ open, onOpenChange }: QuickAddWeightProps) {
	const [pendingValues, setPendingValues] = useState<WeightFormValues | null>(
		null,
	);
	const [pendingId, setPendingId] = useState<string | null>(null);
	const [confirmOpen, setConfirmOpen] = useState(false);
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const unit = useWeightUnit();
	const entries = useWeights().data ?? [];
	const createWeight = useCreateWeight();
	const updateWeight = useUpdateWeight();
	const isSubmitting = createWeight.isPending || updateWeight.isPending;
	const confirmFocus = useFocusReturn(confirmOpen);
	const confirmedRef = useRef(false);

	const resetFlow = () => {
		onOpenChange(false);
		setPendingValues(null);
		setPendingId(null);
		setConfirmOpen(false);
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
			toast.error(
				error instanceof Error
					? m.weight_photo_failed({ message: error.message })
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

		if (existing) {
			confirmFocus.remember(
				document.activeElement instanceof HTMLElement
					? document.activeElement
					: null,
			);
			confirmedRef.current = false;
			setPendingValues(values);
			setPendingId(existing.id);
			setConfirmOpen(true);
			return;
		}

		const created = await createWeight.mutateAsync(entryValues);
		toast.success(m.weight_added());
		resetFlow();
		if (photoFile) {
			await uploadPhotoWithRetry(photoFile, entryValues.date, created.id);
		}
	};

	const handleConfirmUpdate = async () => {
		if (!pendingValues || !pendingId) {
			return;
		}

		const { photoFile, ...entryValues } = pendingValues;
		// An omitted note stays undefined, which keeps the entry's stored note.
		const updated = await updateWeight.mutateAsync({
			id: pendingId,
			...entryValues,
		});
		toast.success(m.weight_updated());
		confirmedRef.current = true;
		resetFlow();
		if (photoFile) {
			await uploadPhotoWithRetry(photoFile, entryValues.date, updated.id);
		}
	};

	const content = (
		<WeightForm
			unit={unit}
			enablePhoto
			isSubmitting={isSubmitting}
			defaultWeightKg={entries[0]?.weightKg}
			existingEntries={entries}
			onSubmit={handleSubmit}
			onCancel={resetFlow}
		/>
	);

	return (
		<>
			<ResponsiveDialog
				open={open}
				onOpenChange={onOpenChange}
				title={m.add_weight()}
				description={m.add_weight_description()}
			>
				{content}
			</ResponsiveDialog>

			<AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
				<AlertDialogContent
					onCloseAutoFocus={(event) => {
						if (confirmedRef.current) {
							// The whole flow closes; the outer dialog restores focus.
							event.preventDefault();
							return;
						}
						confirmFocus.onCloseAutoFocus(event);
					}}
				>
					<AlertDialogHeader>
						<AlertDialogTitle>{m.update_instead()}</AlertDialogTitle>
						<AlertDialogDescription>
							{m.update_instead_description()}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
						<AlertDialogAction
							disabled={isSubmitting}
							onClick={() => {
								void handleConfirmUpdate().catch((error: unknown) => {
									toast.error(
										error instanceof Error ? error.message : m.unable_update(),
									);
								});
							}}
						>
							{m.update_entry()}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}

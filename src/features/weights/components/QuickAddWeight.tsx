import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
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
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
	DrawerTrigger,
} from "#/components/ui/drawer";
import { photosKeys } from "#/features/photos/queries";
import { uploadPhotoFile } from "#/features/photos/upload-photo";
import { useWeightUnit } from "#/features/settings/queries";
import { useMediaQuery } from "#/hooks/use-media-query";
import { authClient } from "#/lib/auth-client";
import { m } from "#/paraglide/messages";
import { useCreateWeight, useUpdateWeight, useWeights } from "../queries";
import { WeightForm, type WeightFormValues } from "./WeightForm";

/**
 * Header quick-add flow. Uses a dialog on desktop and a drawer on mobile, and
 * asks before replacing an entry that already exists for the chosen date.
 *
 * @returns The quick-add trigger and its modal content.
 */
export function QuickAddWeight() {
	const [open, setOpen] = useState(false);
	const [pendingValues, setPendingValues] = useState<WeightFormValues | null>(
		null,
	);
	const [pendingId, setPendingId] = useState<string | null>(null);
	const [confirmOpen, setConfirmOpen] = useState(false);
	const isDesktop = useMediaQuery("(min-width: 768px)");
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const unit = useWeightUnit();
	const entries = useWeights().data ?? [];
	const createWeight = useCreateWeight();
	const updateWeight = useUpdateWeight();
	const isSubmitting = createWeight.isPending || updateWeight.isPending;

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			const isTyping =
				target?.tagName === "INPUT" ||
				target?.tagName === "TEXTAREA" ||
				target?.isContentEditable;

			if (
				event.key.toLowerCase() === "w" &&
				!event.metaKey &&
				!event.ctrlKey &&
				!event.altKey &&
				!isTyping
			) {
				event.preventDefault();
				setOpen(true);
			}
		};

		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);

	const resetFlow = () => {
		setOpen(false);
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
					? `Weight saved, but the photo failed: ${error.message}`
					: "Weight saved, but the photo failed",
				{
					action: {
						label: "Retry",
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
			setPendingValues(values);
			setPendingId(existing.id);
			setConfirmOpen(true);
			return;
		}

		const created = await createWeight.mutateAsync(entryValues);
		toast.success("Weight added");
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
		const updated = await updateWeight.mutateAsync({
			id: pendingId,
			...entryValues,
		});
		toast.success("Weight updated");
		resetFlow();
		if (photoFile) {
			await uploadPhotoWithRetry(photoFile, entryValues.date, updated.id);
		}
	};

	const trigger = (
		<Button type="button" size="sm">
			<Plus className="size-4" aria-hidden="true" />
			{m.add_weight()}
			<span className="hidden text-xs opacity-70 sm:inline">W</span>
		</Button>
	);

	const content = (
		<div className="px-1 pb-4">
			<WeightForm
				unit={unit}
				enablePhoto
				isSubmitting={isSubmitting}
				onSubmit={handleSubmit}
				onCancel={resetFlow}
			/>
		</div>
	);

	return (
		<>
			{isDesktop ? (
				<Dialog open={open} onOpenChange={setOpen}>
					<DialogTrigger asChild>{trigger}</DialogTrigger>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>{m.add_weight()}</DialogTitle>
							<DialogDescription>
								Log today&apos;s weight or choose an earlier date.
							</DialogDescription>
						</DialogHeader>
						{content}
					</DialogContent>
				</Dialog>
			) : (
				<Drawer open={open} onOpenChange={setOpen}>
					<DrawerTrigger asChild>{trigger}</DrawerTrigger>
					<DrawerContent>
						<DrawerHeader>
							<DrawerTitle>{m.add_weight()}</DrawerTitle>
							<DrawerDescription>
								Log today&apos;s weight or choose an earlier date.
							</DrawerDescription>
						</DrawerHeader>
						{content}
					</DrawerContent>
				</Drawer>
			)}

			<AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Update instead?</AlertDialogTitle>
						<AlertDialogDescription>
							There is already an entry for this date. Do you want to replace
							it?
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
						<AlertDialogAction
							disabled={isSubmitting}
							onClick={() => {
								void handleConfirmUpdate().catch((error: unknown) => {
									toast.error(
										error instanceof Error ? error.message : "Unable to update",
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

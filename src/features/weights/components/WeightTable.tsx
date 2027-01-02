import { useQueryClient } from "@tanstack/react-query";
import {
	createColumnHelper,
	tableFeatures,
	useTable,
} from "@tanstack/react-table";
import { Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
} from "#/components/ui/dialog";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { photosKeys } from "#/features/photos/queries";
import { relinkPhotos } from "#/features/photos/server/photos";
import { uploadPhotoFile } from "#/features/photos/upload-photo";
import type { WeightUnit } from "#/features/settings/schemas";
import { useFocusReturn } from "#/hooks/use-focus-return";
import { authClient } from "#/lib/auth-client";
import { formatDate } from "#/lib/format";
import { safeErrorReason, toSafeErrorMessage } from "#/lib/safe-errors";
import { formatWeight } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { usePhotosByEntry } from "../hooks/usePhotosByEntry";
import { showLostWeight } from "../lost-weight";
import {
	useCreateWeight,
	useRemoveWeight,
	useUpdateWeight,
	useWeights,
} from "../queries";
import type { WeightEntryDto } from "../server/weights.repo";
import { WeightForm } from "./WeightForm";
import { WeightTableChange } from "./WeightTableChange";

const features = tableFeatures({});
const helper = createColumnHelper<typeof features, WeightEntryDto>();

type WeightTableProps = {
	entries: WeightEntryDto[];
	unit: WeightUnit;
	/**
	 * Deltas computed from the unfiltered, chronologically sorted history so
	 * filtered or sorted views still show the real change per entry.
	 */
	changes: Map<string, number | null>;
};

/**
 * Table of weight entries with edit and confirmed delete actions. All weights
 * are rendered in the user's chosen unit.
 *
 * @param props.entries - The entries to display.
 * @param props.unit - The unit used for display and input.
 * @param props.changes - Per-entry deltas from the full history.
 * @returns The weight history table.
 */
export function WeightTable({ entries, unit, changes }: WeightTableProps) {
	const [editing, setEditing] = useState<WeightEntryDto | null>(null);
	// Lets a save that waited offline know whether its dialog is still open.
	const editingId = useRef<string | null>(null);
	useEffect(() => {
		editingId.current = editing?.id ?? null;
		return () => {
			editingId.current = null;
		};
	}, [editing]);
	const [pendingDelete, setPendingDelete] = useState<{
		entry: WeightEntryDto;
		/** Linked photos, or null when the lookup failed. */
		photoIds: string[] | null;
	} | null>(null);
	const lookupRef = useRef(false);
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	// The table may show one month only; plausibility needs the full history.
	const allEntries = useWeights().data ?? entries;
	const updateWeight = useUpdateWeight();
	const removeWeight = useRemoveWeight();
	const createWeight = useCreateWeight();
	const findLinkedPhotos = usePhotosByEntry();
	const { onCloseAutoFocus } = useFocusReturn(Boolean(editing));

	const performDelete = useCallback(
		(entry: WeightEntryDto, photoIds: string[]) => {
			void removeWeight
				.mutateAsync(entry.id)
				.then(() => {
					toast.success(m.weight_deleted(), {
						duration: 8000,
						action: {
							label: m.undo(),
							onClick: () => {
								void createWeight
									.mutateAsync({
										date: entry.date,
										weightKg: entry.weightKg,
										note: entry.note ?? undefined,
									})
									.then(async (created) => {
										if (photoIds.length > 0) {
											try {
												await relinkPhotos({
													data: { photoIds, weightEntryId: created.id },
												});
												if (session?.user.id) {
													await queryClient.invalidateQueries({
														queryKey: photosKeys.list(session.user.id),
													});
												}
											} catch {
												// The entry itself is restored; tell the user the photos
												// still need manual attention instead of reporting a failed undo.
												toast.error(m.weight_restored_photos_failed());
												return;
											}
										}
										toast.success(m.weight_added());
									})
									.catch((error: unknown) => {
										toast.error(toSafeErrorMessage(error, m.unable_save()));
									});
							},
						},
					});
				})
				.catch((error: unknown) => {
					toast.error(toSafeErrorMessage(error, m.delete_entry_error()));
				});
		},
		[removeWeight, createWeight, queryClient, session?.user.id],
	);

	const requestDelete = useCallback(
		(entry: WeightEntryDto) => {
			// The lookup may wait for the server; ignore further clicks meanwhile.
			if (lookupRef.current) return;
			lookupRef.current = true;
			void findLinkedPhotos(entry.id)
				.catch(() => null)
				.then((photoIds) => {
					lookupRef.current = false;
					if (photoIds?.length === 0) {
						performDelete(entry, []);
					} else {
						// Also confirm when the links are unknown instead of assuming none.
						setPendingDelete({ entry, photoIds });
					}
				});
		},
		[findLinkedPhotos, performDelete],
	);

	const columns = useMemo(
		() =>
			helper.columns([
				helper.accessor("date", {
					header: m.date(),
					cell: ({ getValue }) => formatDate(getValue(), "medium"),
				}),
				helper.accessor("weightKg", {
					header: m.weight_with_unit({ unit: unit === "KG" ? "kg" : "lb" }),
					cell: ({ getValue }) => formatWeight(getValue(), unit),
				}),
				helper.display({
					id: "change",
					header: m.change(),
					cell: ({ row }) => (
						<WeightTableChange
							change={changes.get(row.original.id) ?? null}
							unit={unit}
						/>
					),
				}),
				helper.accessor("note", {
					header: m.note(),
					cell: ({ getValue }) => {
						const value = getValue();
						return value ? (
							<span className="block max-w-[16rem] truncate" title={value}>
								{value}
							</span>
						) : (
							"—"
						);
					},
				}),
				helper.display({
					id: "actions",
					header: m.actions(),
					cell: ({ row }) => (
						<TooltipProvider>
							<div className="flex justify-end gap-1">
								<Tooltip>
									<TooltipTrigger asChild>
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											className="max-sm:size-10"
											aria-label={m.edit_entry_aria({
												date: formatDate(row.original.date, "medium"),
											})}
											onClick={() => setEditing(row.original)}
										>
											<Pencil className="size-4" aria-hidden="true" />
										</Button>
									</TooltipTrigger>
									<TooltipContent>{m.edit_entry()}</TooltipContent>
								</Tooltip>
								<Tooltip>
									<TooltipTrigger asChild>
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											className="max-sm:size-10 text-muted-foreground focus-visible:text-destructive hover:bg-destructive/10 hover:text-destructive"
											aria-label={m.delete_entry_aria({
												date: formatDate(row.original.date, "medium"),
											})}
											onClick={() => requestDelete(row.original)}
										>
											<Trash2 className="size-4" aria-hidden="true" />
										</Button>
									</TooltipTrigger>
									<TooltipContent>{m.delete_entry()}</TooltipContent>
								</Tooltip>
							</div>
						</TooltipProvider>
					),
				}),
			]),
		[unit, changes, requestDelete],
	);

	const table = useTable({ features, columns, data: entries });

	return (
		<>
			<div className="hidden sm:block">
				<div className="overflow-hidden rounded-xl border bg-card shadow-xs [&_:is(td,th):first-child]:pl-5 [&_:is(td,th):last-child]:pr-4">
					<Table>
						<TableHeader>
							{table.getHeaderGroups().map((group) => (
								<TableRow key={group.id}>
									{group.headers.map((header) => (
										<TableHead
											key={header.id}
											className={
												header.column.id === "actions"
													? "sticky right-0 bg-card text-right"
													: undefined
											}
										>
											{header.isPlaceholder ? null : (
												<table.FlexRender header={header} />
											)}
										</TableHead>
									))}
								</TableRow>
							))}
						</TableHeader>
						<TableBody>
							{table.getRowModel().rows.length === 0 ? (
								<TableRow>
									<TableCell
										colSpan={columns.length}
										className="h-24 text-center text-muted-foreground"
									>
										{m.no_entries_table()}
									</TableCell>
								</TableRow>
							) : (
								table.getRowModel().rows.map((row) => (
									<TableRow key={row.id}>
										{row.getAllCells().map((cell) => (
											<TableCell
												key={cell.id}
												className={
													cell.column.id === "actions"
														? "sticky right-0 bg-card"
														: undefined
												}
											>
												<table.FlexRender cell={cell} />
											</TableCell>
										))}
									</TableRow>
								))
							)}
						</TableBody>
					</Table>
				</div>
			</div>

			<div className="sm:hidden">
				{entries.length === 0 ? (
					<div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
						{m.no_entries_yet()}
					</div>
				) : (
					<div className="divide-y rounded-xl border bg-card shadow-xs">
						{entries.map((entry) => {
							const change = changes.get(entry.id) ?? null;
							return (
								<div
									key={entry.id}
									className="flex items-center gap-2 py-2 pr-2 pl-4"
								>
									<div className="min-w-0 flex-1 space-y-0.5">
										<div className="flex items-baseline justify-between gap-2">
											<span className="text-sm">
												{formatDate(entry.date, "medium")}
											</span>
											<span className="font-semibold tabular-nums">
												{formatWeight(entry.weightKg, unit)}
											</span>
										</div>
										<div className="flex min-w-0 items-center justify-between gap-2 text-sm text-muted-foreground">
											<span
												className="min-w-0 flex-1 truncate"
												title={entry.note ?? undefined}
											>
												{entry.note}
											</span>
											<WeightTableChange
												change={change}
												unit={unit}
												withLabel
											/>
										</div>
									</div>
									<div className="flex shrink-0">
										<Button
											type="button"
											variant="ghost"
											size="icon"
											aria-label={m.edit_entry_aria({
												date: formatDate(entry.date, "medium"),
											})}
											onClick={() => setEditing(entry)}
										>
											<Pencil className="size-4" aria-hidden="true" />
										</Button>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="text-muted-foreground focus-visible:text-destructive hover:bg-destructive/10 hover:text-destructive"
											aria-label={m.delete_entry_aria({
												date: formatDate(entry.date, "medium"),
											})}
											onClick={() => requestDelete(entry)}
										>
											<Trash2 className="size-4" aria-hidden="true" />
										</Button>
									</div>
								</div>
							);
						})}
					</div>
				)}
			</div>

			<AlertDialog
				open={Boolean(pendingDelete)}
				onOpenChange={(open) => {
					if (!open) {
						setPendingDelete(null);
					}
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{pendingDelete?.photoIds === null
								? m.delete_entry()
								: m.delete_entry_with_photos_title()}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{pendingDelete?.photoIds === null
								? m.delete_entry_photos_unknown_description()
								: m.delete_entry_with_photos_description()}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => {
								if (pendingDelete) {
									performDelete(
										pendingDelete.entry,
										pendingDelete.photoIds ?? [],
									);
									setPendingDelete(null);
								}
							}}
						>
							{m.delete()}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<Dialog
				open={Boolean(editing)}
				onOpenChange={(open) => !open && setEditing(null)}
			>
				<DialogContent onCloseAutoFocus={onCloseAutoFocus}>
					<DialogHeader>
						<DialogTitle>{m.edit_weight()}</DialogTitle>
						<DialogDescription>{m.edit_weight_description()}</DialogDescription>
					</DialogHeader>
					{editing ? (
						<WeightForm
							unit={unit}
							enablePhoto
							submitLabel={m.update_entry()}
							isSubmitting={updateWeight.isPending}
							isPaused={updateWeight.isPaused}
							initialValues={editing}
							comparisonEntries={allEntries.filter(
								(entry) => entry.id !== editing.id,
							)}
							onCancel={() => setEditing(null)}
							onSubmit={async (values) => {
								const { photoFile, ...entryValues } = values;
								const updated = await updateWeight
									.mutateAsync({
										id: editing.id,
										...entryValues,
										// The dialog shows the stored note, so empty means clear it.
										note: entryValues.note ?? null,
									})
									.catch((error) => {
										// The form that would show the error is gone.
										if (editingId.current !== editing.id) {
											showLostWeight(error, entryValues, unit);
										}
										throw error;
									});
								toast.success(m.weight_updated());
								// Saved after waiting offline: another entry may be open now.
								setEditing((current) =>
									current?.id === editing.id ? null : current,
								);
								if (photoFile) {
									try {
										await uploadPhotoFile({
											file: photoFile,
											takenOn: entryValues.date,
											weightEntryId: updated.id,
										});
										if (session?.user.id) {
											await queryClient.invalidateQueries({
												queryKey: photosKeys.list(session.user.id),
											});
										}
									} catch (error) {
										const reason = safeErrorReason(error);
										toast.error(
											reason
												? m.entry_photo_failed({ message: reason })
												: m.entry_photo_failed_generic(),
										);
									}
								}
							}}
						/>
					) : null}
				</DialogContent>
			</Dialog>
		</>
	);
}

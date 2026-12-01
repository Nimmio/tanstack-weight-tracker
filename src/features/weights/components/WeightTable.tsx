import { useQueryClient } from "@tanstack/react-query";
import {
	createColumnHelper,
	tableFeatures,
	useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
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
import { uploadPhotoFile } from "#/features/photos/upload-photo";
import type { WeightUnit } from "#/features/settings/schemas";
import { authClient } from "#/lib/auth-client";
import { parseIsoDate } from "#/lib/dates";
import { formatNumber } from "#/lib/format";
import { formatWeight, toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { useRemoveWeight, useUpdateWeight } from "../queries";
import type { WeightEntryDto } from "../server/weights.repo";
import { WeightForm } from "./WeightForm";

const features = tableFeatures({});
const helper = createColumnHelper<typeof features, WeightEntryDto>();

type WeightTableProps = {
	entries: WeightEntryDto[];
	unit: WeightUnit;
};

/**
 * Table of weight entries with edit and confirmed delete actions. All weights
 * are rendered in the user's chosen unit.
 *
 * @param props.entries - The signed-in user's entries.
 * @param props.unit - The unit used for display and input.
 * @returns The weight history table.
 */
export function WeightTable({ entries, unit }: WeightTableProps) {
	const [editing, setEditing] = useState<WeightEntryDto | null>(null);
	const [deleting, setDeleting] = useState<WeightEntryDto | null>(null);
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const updateWeight = useUpdateWeight();
	const removeWeight = useRemoveWeight();

	const changeFor = useCallback(
		(entry: WeightEntryDto) => {
			const index = entries.findIndex((item) => item.id === entry.id);
			const previous = entries[index + 1];
			return previous ? entry.weightKg - previous.weightKg : null;
		},
		[entries],
	);

	const columns = useMemo(
		() =>
			helper.columns([
				helper.accessor("date", {
					header: "Date",
					cell: ({ getValue }) =>
						parseIsoDate(getValue()).toLocaleDateString(undefined, {
							year: "numeric",
							month: "short",
							day: "numeric",
						}),
				}),
				helper.accessor("weightKg", {
					header: `Weight (${unit === "KG" ? "kg" : "lb"})`,
					cell: ({ getValue }) => formatWeight(getValue(), unit),
				}),
				helper.display({
					id: "change",
					header: m.change(),
					cell: ({ row }) => {
						const change = changeFor(row.original);
						if (change === null) {
							return "—";
						}
						const magnitude = toDisplay(Math.abs(change), unit);
						const Arrow = change < 0 ? ArrowDown : ArrowUp;
						return (
							<span className="inline-flex items-center gap-1 tabular-nums">
								<Arrow className="size-3" aria-hidden="true" />
								{change > 0 ? "+" : change < 0 ? "-" : ""}
								{formatNumber(magnitude)} {unitSymbol(unit)}
							</span>
						);
					},
				}),
				helper.accessor("note", {
					header: "Note",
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
					header: "Actions",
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
											aria-label={`Edit entry from ${row.original.date}`}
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
											className="max-sm:size-10 text-destructive hover:bg-destructive/10 hover:text-destructive"
											aria-label={`Delete entry from ${row.original.date}`}
											onClick={() => setDeleting(row.original)}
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
		[unit, changeFor],
	);

	const table = useTable({ features, columns, data: entries });

	return (
		<>
			<div className="hidden sm:block">
				<div className="overflow-hidden rounded-lg border bg-card">
					<Table>
						<TableHeader>
							{table.getHeaderGroups().map((group) => (
								<TableRow key={group.id}>
									{group.headers.map((header) => (
										<TableHead
											key={header.id}
											className={
												header.column.id === "actions"
													? "sticky right-0 bg-card"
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
										No weight entries yet.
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

			<div className="space-y-2 sm:hidden">
				{entries.length === 0 ? (
					<div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
						{m.no_entries_yet()}
					</div>
				) : (
					entries.map((entry) => {
						const change = changeFor(entry);
						const magnitude =
							change === null ? null : toDisplay(Math.abs(change), unit);
						return (
							<div key={entry.id} className="rounded-lg border bg-card p-3">
								<div className="flex items-center justify-between gap-2">
									<span className="text-sm text-muted-foreground">
										{parseIsoDate(entry.date).toLocaleDateString(undefined, {
											year: "numeric",
											month: "short",
											day: "numeric",
										})}
									</span>
									<span className="font-medium tabular-nums">
										{formatWeight(entry.weightKg, unit)}
									</span>
								</div>
								<div className="mt-1 flex items-center justify-between gap-2">
									<span className="min-w-0 truncate text-sm text-muted-foreground">
										{entry.note ?? "—"}
										{magnitude !== null && change !== null && change !== 0 ? (
											<span className="ml-2 tabular-nums">
												{change > 0 ? "+" : "-"}
												{formatNumber(magnitude)} {unitSymbol(unit)}
											</span>
										) : null}
									</span>
									<div className="flex shrink-0 gap-1">
										<Button
											type="button"
											variant="ghost"
											size="icon"
											aria-label={`Edit entry from ${entry.date}`}
											onClick={() => setEditing(entry)}
										>
											<Pencil className="size-4" aria-hidden="true" />
										</Button>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="text-destructive hover:bg-destructive/10 hover:text-destructive"
											aria-label={`Delete entry from ${entry.date}`}
											onClick={() => setDeleting(entry)}
										>
											<Trash2 className="size-4" aria-hidden="true" />
										</Button>
									</div>
								</div>
							</div>
						);
					})
				)}
			</div>

			<Dialog
				open={Boolean(editing)}
				onOpenChange={(open) => !open && setEditing(null)}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Edit weight</DialogTitle>
						<DialogDescription>
							Update the values for this entry.
						</DialogDescription>
					</DialogHeader>
					{editing ? (
						<WeightForm
							unit={unit}
							enablePhoto
							submitLabel="Update entry"
							isSubmitting={updateWeight.isPending}
							initialValues={editing}
							onCancel={() => setEditing(null)}
							onSubmit={async (values) => {
								const { photoFile, ...entryValues } = values;
								const updated = await updateWeight.mutateAsync({
									id: editing.id,
									...entryValues,
								});
								toast.success("Weight updated");
								setEditing(null);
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
										toast.error(
											error instanceof Error
												? `Entry saved, but the photo failed: ${error.message}`
												: "Entry saved, but the photo failed",
										);
									}
								}
							}}
						/>
					) : null}
				</DialogContent>
			</Dialog>

			<AlertDialog
				open={Boolean(deleting)}
				onOpenChange={(open) => !open && setDeleting(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete this entry?</AlertDialogTitle>
						<AlertDialogDescription>
							This permanently removes the weight entry.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={removeWeight.isPending}
							onClick={() => {
								if (!deleting) {
									return;
								}
								void removeWeight
									.mutateAsync(deleting.id)
									.then(() => {
										toast.success("Weight deleted");
										setDeleting(null);
									})
									.catch((error: unknown) => {
										toast.error(
											error instanceof Error
												? error.message
												: "Unable to delete entry",
										);
									});
							}}
						>
							Delete
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}

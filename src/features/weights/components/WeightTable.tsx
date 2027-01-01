import { useQueryClient } from "@tanstack/react-query";
import {
	createColumnHelper,
	tableFeatures,
	useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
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
import { photosKeys, usePhotos } from "#/features/photos/queries";
import { relinkPhotos } from "#/features/photos/server/photos";
import { uploadPhotoFile } from "#/features/photos/upload-photo";
import type { WeightUnit } from "#/features/settings/schemas";
import { useFocusReturn } from "#/hooks/use-focus-return";
import { authClient } from "#/lib/auth-client";
import { formatDate, formatNumber } from "#/lib/format";
import { formatWeight, toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { useCreateWeight, useRemoveWeight, useUpdateWeight } from "../queries";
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
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const updateWeight = useUpdateWeight();
	const removeWeight = useRemoveWeight();
	const createWeight = useCreateWeight();
	const photos = usePhotos().data ?? [];
	const { onCloseAutoFocus } = useFocusReturn(Boolean(editing));

	const changeFor = useCallback(
		(entry: WeightEntryDto) => {
			const index = entries.findIndex((item) => item.id === entry.id);
			const previous = entries[index + 1];
			return previous ? entry.weightKg - previous.weightKg : null;
		},
		[entries],
	);

	const handleDelete = useCallback(
		(entry: WeightEntryDto) => {
			const photoIds = photos
				.filter((photo) => photo.weightEntryId === entry.id)
				.map((photo) => photo.id);
			void removeWeight
				.mutateAsync(entry.id)
				.then(() => {
					toast.success(m.weight_deleted(), {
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
											await relinkPhotos({
												data: { photoIds, weightEntryId: created.id },
											});
											if (session?.user.id) {
												await queryClient.invalidateQueries({
													queryKey: photosKeys.list(session.user.id),
												});
											}
										}
										toast.success(m.weight_added());
									})
									.catch((error: unknown) => {
										toast.error(
											error instanceof Error ? error.message : m.unable_save(),
										);
									});
							},
						},
					});
				})
				.catch((error: unknown) => {
					toast.error(
						error instanceof Error ? error.message : m.delete_entry_error(),
					);
				});
		},
		[removeWeight, createWeight, photos, queryClient, session?.user.id],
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
											className="max-sm:size-10 text-destructive hover:bg-destructive/10 hover:text-destructive"
											aria-label={m.delete_entry_aria({
												date: formatDate(row.original.date, "medium"),
											})}
											onClick={() => handleDelete(row.original)}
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
		[unit, changeFor, handleDelete],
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
										{formatDate(entry.date, "medium")}
									</span>
									<span className="font-medium tabular-nums">
										{formatWeight(entry.weightKg, unit)}
									</span>
								</div>
								<div className="mt-1 flex items-center justify-between gap-2">
									<div className="flex min-w-0 flex-1 items-center gap-2 text-sm text-muted-foreground">
										{entry.note ? (
											<span className="min-w-0 truncate" title={entry.note}>
												{entry.note}
											</span>
										) : null}
										{magnitude !== null && change !== null && change !== 0 ? (
											<span className="shrink-0 tabular-nums">
												{change > 0 ? "+" : "-"}
												{formatNumber(magnitude)} {unitSymbol(unit)}
											</span>
										) : null}
									</div>
									<div className="flex shrink-0 gap-1">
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
											className="text-destructive hover:bg-destructive/10 hover:text-destructive"
											aria-label={m.delete_entry_aria({
												date: formatDate(entry.date, "medium"),
											})}
											onClick={() => handleDelete(entry)}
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
							initialValues={editing}
							onCancel={() => setEditing(null)}
							onSubmit={async (values) => {
								const { photoFile, ...entryValues } = values;
								const updated = await updateWeight.mutateAsync({
									id: editing.id,
									...entryValues,
								});
								toast.success(m.weight_updated());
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
												? m.entry_photo_failed({ message: error.message })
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

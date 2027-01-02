import { Trash2 } from "lucide-react";
import { useId } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";
import { useRemoveMeasurement, useSaveMeasurement } from "../queries";
import type { MeasurementDto } from "../server/measurements.repo";

type MeasurementsListProps = {
	entries: MeasurementDto[];
	typeLabel: string;
	formatValue: (value: number) => string;
};

/**
 * Lists the recorded values of one measurement type, newest first. Values are
 * deleted immediately, with an undo action in the toast.
 *
 * @param props.entries - Measurements of a single type.
 * @param props.typeLabel - Localized name of that type.
 * @param props.formatValue - Formats a stored value with its display unit.
 * @returns The list with a delete button per value.
 */
export function MeasurementsList({
	entries,
	typeLabel,
	formatValue,
}: MeasurementsListProps) {
	const titleId = useId();
	const removeMeasurement = useRemoveMeasurement();
	const saveMeasurement = useSaveMeasurement();
	const newestFirst = [...entries].sort((a, b) => b.date.localeCompare(a.date));

	const restore = async (entry: MeasurementDto) => {
		try {
			await saveMeasurement.mutateAsync({
				date: entry.date,
				type: entry.type,
				value: entry.value,
			});
			toast.success(m.measurement_saved());
		} catch {
			toast.error(m.measurement_error());
		}
	};

	const remove = async (entry: MeasurementDto) => {
		try {
			await removeMeasurement.mutateAsync(entry.id);
			toast.success(m.measurement_deleted(), {
				duration: 8000,
				action: {
					label: m.undo(),
					onClick: () => {
						void restore(entry);
					},
				},
			});
		} catch {
			toast.error(m.measurement_delete_error());
		}
	};

	return (
		<div className="space-y-2">
			<p id={titleId} className="text-sm font-medium">
				{m.measurements_list_title()}
			</p>
			<ul
				aria-labelledby={titleId}
				className="max-h-64 divide-y overflow-y-auto rounded-md border"
			>
				{newestFirst.map((entry) => {
					const date = formatDate(entry.date, "medium");
					return (
						<li
							key={entry.id}
							className="flex items-center gap-3 py-1 pr-1 pl-3 text-sm"
						>
							<span className="text-muted-foreground">{date}</span>
							<span className="ml-auto font-medium tabular-nums">
								{formatValue(entry.value)}
							</span>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								className="size-10 text-destructive hover:bg-destructive/10 hover:text-destructive"
								aria-label={m.measurement_delete_aria({
									type: typeLabel,
									date,
								})}
								disabled={removeMeasurement.isPending}
								onClick={() => {
									void remove(entry);
								}}
							>
								<Trash2 className="size-4" aria-hidden="true" />
							</Button>
						</li>
					);
				})}
			</ul>
		</div>
	);
}

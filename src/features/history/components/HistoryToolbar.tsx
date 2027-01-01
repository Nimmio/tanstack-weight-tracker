import { Download } from "lucide-react";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { ImportWeightsButton } from "#/features/weights/components/ImportWeightsButton";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";

/** Sentinel value for the "all months" filter option. */
export const ALL_MONTHS = "all";

type HistoryToolbarProps = {
	month: string;
	onMonthChange: (month: string) => void;
	months: string[];
	newestFirst: boolean;
	onSortChange: (newestFirst: boolean) => void;
	onExportCsv: () => void;
	exportDisabled: boolean;
};

/**
 * History controls with visible labels for month and sort order. Actions wrap
 * cleanly on narrow viewports instead of overflowing the page.
 *
 * @param props - Current filters and action callbacks.
 * @returns The toolbar controls.
 */
export function HistoryToolbar({
	month,
	onMonthChange,
	months,
	newestFirst,
	onSortChange,
	onExportCsv,
	exportDisabled,
}: HistoryToolbarProps) {
	return (
		<div className="flex flex-wrap items-end gap-3">
			<div className="space-y-1.5">
				<Label htmlFor="history-month">{m.filter_month()}</Label>
				<Select value={month} onValueChange={onMonthChange}>
					<SelectTrigger
						id="history-month"
						className="w-44"
						aria-label={m.filter_month()}
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ALL_MONTHS}>{m.all_months()}</SelectItem>
						{months.map((value) => (
							<SelectItem key={value} value={value}>
								{formatDate(`${value}-01`, "monthYear")}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>

			<div className="space-y-1.5">
				<Label htmlFor="history-sort">{m.sort_order()}</Label>
				<Select
					value={newestFirst ? "desc" : "asc"}
					onValueChange={(value) => onSortChange(value === "desc")}
				>
					<SelectTrigger
						id="history-sort"
						className="w-44"
						aria-label={m.sort_order()}
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="desc">{m.newest_first()}</SelectItem>
						<SelectItem value="asc">{m.oldest_first()}</SelectItem>
					</SelectContent>
				</Select>
			</div>

			<div className="flex flex-wrap items-center gap-2">
				<ImportWeightsButton />
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={onExportCsv}
					disabled={exportDisabled}
				>
					<Download className="size-4" aria-hidden="true" />
					{m.export_csv()}
				</Button>
			</div>
		</div>
	);
}

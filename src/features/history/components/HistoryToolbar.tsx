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
import { ALL_MONTHS } from "../monthFilter";

export { ALL_MONTHS };

type HistoryToolbarProps = {
	month: string;
	onMonthChange: (month: string) => void;
	months: string[];
	newestFirst: boolean;
	onSortChange: (newestFirst: boolean) => void;
	onExportCsv: () => void;
	exportDisabled: boolean;
	/** Shows progress feedback while the full-history export is loading. */
	exporting?: boolean;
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
	exporting = false,
}: HistoryToolbarProps) {
	return (
		<div className="grid gap-3 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-end">
			<div className="min-w-0 space-y-1.5">
				<Label htmlFor="history-month">{m.filter_month()}</Label>
				<Select value={month} onValueChange={onMonthChange}>
					<SelectTrigger
						id="history-month"
						className="w-full sm:w-44"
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

			<div className="min-w-0 space-y-1.5">
				<Label htmlFor="history-sort">{m.sort_order()}</Label>
				<Select
					value={newestFirst ? "desc" : "asc"}
					onValueChange={(value) => onSortChange(value === "desc")}
				>
					<SelectTrigger
						id="history-sort"
						className="w-full sm:w-44"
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

			<div className="flex flex-wrap items-center gap-2 min-[360px]:col-span-2">
				<ImportWeightsButton />
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={onExportCsv}
					disabled={exportDisabled}
				>
					<Download className="size-4" aria-hidden="true" />
					{exporting ? m.exporting() : m.export_csv()}
				</Button>
			</div>
		</div>
	);
}

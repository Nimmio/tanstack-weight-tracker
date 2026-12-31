import { createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Skeleton } from "#/components/ui/skeleton";
import { useWeightUnit } from "#/features/settings/queries";
import { ImportWeightsButton } from "#/features/weights/components/ImportWeightsButton";
import { WeightTable } from "#/features/weights/components/WeightTable";
import { useWeights, weightsQueryOptions } from "#/features/weights/queries";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { downloadCsv } from "#/lib/csv";
import { formatDate } from "#/lib/format";
import { toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";

export const Route = createFileRoute("/_authed/history")({
	loader: async ({ context }) => {
		await context.queryClient.ensureQueryData(
			weightsQueryOptions(context.user.id),
		);
	},
	head: () => ({ meta: [{ title: m.title_history() }] }),
	component: HistoryPage,
});

const MeasurementsCard = lazy(() =>
	import("#/features/measurements/components/MeasurementsCard").then(
		(module) => ({ default: module.MeasurementsCard }),
	),
);

const ALL_MONTHS = "all";

/**
 * Full weight history with a month filter, sort order, and CSV export.
 *
 * @returns The history page.
 */
function HistoryPage() {
	const { data: entries = [] } = useWeights();
	const unit = useWeightUnit();
	const [month, setMonth] = useState(ALL_MONTHS);
	const [newestFirst, setNewestFirst] = useState(true);

	const months = useMemo(
		() =>
			[...new Set(entries.map((entry) => entry.date.slice(0, 7)))].sort(
				(a, b) => b.localeCompare(a),
			),
		[entries],
	);

	const visible = useMemo(() => {
		const filtered =
			month === ALL_MONTHS
				? entries
				: entries.filter((entry) => entry.date.startsWith(month));
		return [...filtered].sort((a, b) =>
			newestFirst ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
		);
	}, [entries, month, newestFirst]);

	const exportCsv = () => {
		const header = ["date", `weight (${unitSymbol(unit)})`, "note"];
		const rows = visible.map((entry) => [
			entry.date,
			String(toDisplay(entry.weightKg, unit)),
			entry.note ?? "",
		]);
		downloadCsv("weight-history.csv", [header, ...rows]);
	};

	return (
		<main id="main" className="page-wrap space-y-6 px-4 pt-10 pb-8">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<h1 className="display-title text-3xl font-bold text-foreground">
					{m.history()}
				</h1>
				<div className="flex flex-wrap items-center gap-2">
					<Select value={month} onValueChange={setMonth}>
						<SelectTrigger className="w-44" aria-label={m.all_months()}>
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
					<Select
						value={newestFirst ? "desc" : "asc"}
						onValueChange={(value) => setNewestFirst(value === "desc")}
					>
						<SelectTrigger className="w-44" aria-label={m.newest_first()}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="desc">{m.newest_first()}</SelectItem>
							<SelectItem value="asc">{m.oldest_first()}</SelectItem>
						</SelectContent>
					</Select>
					<ImportWeightsButton />
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={exportCsv}
						disabled={visible.length === 0}
					>
						<Download className="size-4" aria-hidden="true" />
						{m.export_csv()}
					</Button>
				</div>
			</div>

			{visible.length === 0 ? (
				<p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
					{m.history_empty()}
				</p>
			) : (
				<WeightTable entries={visible as WeightEntryDto[]} unit={unit} />
			)}
			<Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
				<MeasurementsCard />
			</Suspense>
		</main>
	);
}

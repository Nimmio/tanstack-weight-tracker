import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useMemo, useState } from "react";
import { ChunkErrorBoundary } from "#/components/ChunkErrorBoundary";
import { Skeleton } from "#/components/ui/skeleton";
import { QueryErrorAlert } from "#/features/dashboard/components/QueryErrorAlert";
import { HistoryEmptyState } from "#/features/history/components/HistoryEmptyState";
import {
	ALL_MONTHS,
	HistoryToolbar,
} from "#/features/history/components/HistoryToolbar";
import { useWeightUnit } from "#/features/settings/queries";
import { WeightTable } from "#/features/weights/components/WeightTable";
import { useWeights, weightsQueryOptions } from "#/features/weights/queries";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { downloadWeightCsv } from "#/lib/weight-csv";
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

/**
 * Full weight history with a month filter, sort order, and CSV export.
 *
 * @returns The history page.
 */
function HistoryPage() {
	const weights = useWeights();
	const entries = weights.data ?? [];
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
		downloadWeightCsv("weight-history.csv", visible, unit);
	};

	return (
		<main id="main" className="page-wrap space-y-6 px-4 pt-10 pb-8">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<h1 className="display-title text-3xl font-bold text-foreground">
					{m.history()}
				</h1>
				<HistoryToolbar
					month={month}
					onMonthChange={setMonth}
					months={months}
					newestFirst={newestFirst}
					onSortChange={setNewestFirst}
					onExportCsv={exportCsv}
					exportDisabled={visible.length === 0}
				/>
			</div>

			{weights.isError ? (
				<QueryErrorAlert
					onRetry={() => void weights.refetch()}
					retrying={Boolean(weights.isFetching)}
				/>
			) : visible.length === 0 ? (
				<HistoryEmptyState
					filterActive={entries.length > 0 && month !== ALL_MONTHS}
					onResetFilter={() => setMonth(ALL_MONTHS)}
				/>
			) : (
				<WeightTable entries={visible as WeightEntryDto[]} unit={unit} />
			)}
			<ChunkErrorBoundary>
				<Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
					<MeasurementsCard />
				</Suspense>
			</ChunkErrorBoundary>
		</main>
	);
}

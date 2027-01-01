import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChunkErrorBoundary } from "#/components/ChunkErrorBoundary";
import { LoadMore } from "#/components/LoadMore";
import { Skeleton } from "#/components/ui/skeleton";
import { QueryErrorAlert } from "#/features/dashboard/components/QueryErrorAlert";
import { useSettings, useWeightUnit } from "#/features/settings/queries";
import { visibleSections } from "#/features/settings/visible-sections";
import { WeightTable } from "#/features/weights/components/WeightTable";
import { useWeightMonths, useWeightsPage } from "#/features/weights/queries";
import { listWeights } from "#/features/weights/server/weights";
import { downloadWeightCsv } from "#/lib/weight-csv";
import { m } from "#/paraglide/messages";
import { changesFromPreviousWeights } from "../changesFromPreviousWeights";
import { loadFilteredHistory } from "../exportHistory";
import { ALL_MONTHS, resolveEffectiveMonth } from "../monthFilter";
import { HistoryEmptyState } from "./HistoryEmptyState";
import { HistoryToolbar } from "./HistoryToolbar";

const MeasurementsCard = lazy(() =>
	import("#/features/measurements/components/MeasurementsCard").then(
		(module) => ({ default: module.MeasurementsCard }),
	),
);

/**
 * Full weight history with a month filter, server-side sort order, infinite
 * pagination, and CSV export of the complete filtered history.
 *
 * @returns The history page.
 */
export function HistoryPage() {
	const unit = useWeightUnit();
	const { showMeasurements } = visibleSections(useSettings().data);
	const [month, setMonth] = useState(ALL_MONTHS);
	const [newestFirst, setNewestFirst] = useState(true);
	const [isExporting, setIsExporting] = useState(false);

	const monthsQuery = useWeightMonths();
	const months = useMemo(() => monthsQuery.data ?? [], [monthsQuery.data]);
	// Deleting the last entry of a month removes it from the options; derive a
	// valid selection so the select never points at a missing option.
	const effectiveMonth = resolveEffectiveMonth(month, months);

	const order = newestFirst ? "desc" : "asc";
	const queryMonth = effectiveMonth === ALL_MONTHS ? undefined : effectiveMonth;
	const weights = useWeightsPage({ month: queryMonth, order });

	const entries = useMemo(
		() => weights.data?.pages.flatMap((page) => page.items) ?? [],
		[weights.data],
	);
	// Deltas come from the server's full-history previousWeightKg so they stay
	// correct across loaded pages and month boundaries.
	const changes = useMemo(() => changesFromPreviousWeights(entries), [entries]);

	const loadMore = useCallback(() => {
		if (weights.hasNextPage && !weights.isFetchingNextPage) {
			void weights.fetchNextPage();
		}
	}, [weights.hasNextPage, weights.isFetchingNextPage, weights.fetchNextPage]);

	const exportCsv = useCallback(() => {
		if (isExporting) return;
		setIsExporting(true);
		void loadFilteredHistory(() => listWeights(), effectiveMonth, newestFirst)
			.then((all) => {
				downloadWeightCsv("weight-history.csv", all, unit);
			})
			.catch(() => {
				toast.error(m.export_failed());
			})
			.finally(() => {
				setIsExporting(false);
			});
	}, [effectiveMonth, newestFirst, isExporting, unit]);

	const hasEntries = entries.length > 0;
	const initialError = weights.isError && !hasEntries;

	return (
		<main id="main" className="page-wrap space-y-6 pt-6 sm:pt-8 pb-8">
			<h1 className="display-title text-3xl font-bold text-foreground">
				{m.history()}
			</h1>
			<HistoryToolbar
				month={effectiveMonth}
				onMonthChange={setMonth}
				months={months}
				newestFirst={newestFirst}
				onSortChange={setNewestFirst}
				onExportCsv={exportCsv}
				exportDisabled={isExporting || !hasEntries}
				exporting={isExporting}
			/>

			{weights.isPending ? (
				<Skeleton className="h-64 w-full" />
			) : initialError ? (
				<QueryErrorAlert
					onRetry={() => void weights.refetch()}
					retrying={Boolean(weights.isFetching)}
				/>
			) : !hasEntries ? (
				<HistoryEmptyState
					filterActive={effectiveMonth !== ALL_MONTHS}
					onResetFilter={() => setMonth(ALL_MONTHS)}
				/>
			) : (
				<>
					<WeightTable entries={entries} unit={unit} changes={changes} />
					<LoadMore
						status={m.entries_loaded({ count: entries.length })}
						hasMore={Boolean(weights.hasNextPage)}
						isFetching={weights.isFetchingNextPage}
						isError={weights.isFetchNextPageError}
						onLoadMore={loadMore}
					/>
				</>
			)}
			{showMeasurements ? (
				<ChunkErrorBoundary>
					<Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
						<MeasurementsCard />
					</Suspense>
				</ChunkErrorBoundary>
			) : null}
		</main>
	);
}

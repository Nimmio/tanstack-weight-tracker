import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useMemo, useState } from "react";
import { ChunkErrorBoundary } from "#/components/ChunkErrorBoundary";
import { Skeleton } from "#/components/ui/skeleton";
import { QueryErrorAlert } from "#/features/dashboard/components/QueryErrorAlert";
import { HistoryEmptyState } from "#/features/history/components/HistoryEmptyState";
import { HistoryToolbar } from "#/features/history/components/HistoryToolbar";
import {
	ALL_MONTHS,
	filterByMonth,
	resolveEffectiveMonth,
} from "#/features/history/monthFilter";
import { useWeightUnit } from "#/features/settings/queries";
import { computeChanges } from "#/features/weights/changes";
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

	// Deleting the last entry of a month removes it from the options; derive a
	// valid selection so the select never points at a missing option.
	const effectiveMonth = resolveEffectiveMonth(month, months);

	const visible = useMemo(() => {
		const filtered = filterByMonth(entries, effectiveMonth);
		return [...filtered].sort((a, b) =>
			newestFirst ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
		);
	}, [entries, effectiveMonth, newestFirst]);

	const changes = useMemo(() => computeChanges(entries), [entries]);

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
					month={effectiveMonth}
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
					filterActive={entries.length > 0 && effectiveMonth !== ALL_MONTHS}
					onResetFilter={() => setMonth(ALL_MONTHS)}
				/>
			) : (
				<WeightTable
					entries={visible as WeightEntryDto[]}
					unit={unit}
					changes={changes}
				/>
			)}
			<ChunkErrorBoundary>
				<Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
					<MeasurementsCard />
				</Suspense>
			</ChunkErrorBoundary>
		</main>
	);
}

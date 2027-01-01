import { type ComponentProps, lazy, Suspense } from "react";
import { ChunkErrorBoundary } from "#/components/ChunkErrorBoundary";
import { Skeleton } from "#/components/ui/skeleton";

const WeightChart = lazy(() =>
	import("#/features/chart/components/WeightChart").then((module) => ({
		default: module.WeightChart,
	})),
);

type WeightChartComponent =
	typeof import("#/features/chart/components/WeightChart")["WeightChart"];
type LazyWeightChartProps = ComponentProps<WeightChartComponent>;

/**
 * Lazily loads the Recharts-based weight chart and holds its chart height while
 * the bundle is fetched.
 *
 * @param props - Weight chart props.
 * @returns The chart wrapped in a suspense boundary.
 */
export function LazyWeightChart(props: LazyWeightChartProps) {
	return (
		<ChunkErrorBoundary>
			<Suspense
				fallback={
					<div className="space-y-3">
						<Skeleton className="h-5 w-32" />
						<Skeleton className="h-[220px] w-full sm:h-[320px]" />
					</div>
				}
			>
				<WeightChart {...props} />
			</Suspense>
		</ChunkErrorBoundary>
	);
}

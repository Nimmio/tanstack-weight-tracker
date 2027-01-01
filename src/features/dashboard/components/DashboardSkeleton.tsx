import { Card, CardContent } from "#/components/ui/card";
import { Skeleton } from "#/components/ui/skeleton";

/**
 * Loading placeholder that mirrors the dashboard's title, stats grid, chart,
 * and recent entries layout to avoid a layout jump when data arrives.
 *
 * @returns The dashboard skeleton.
 */
export function DashboardSkeleton() {
	return (
		<div className="space-y-3 sm:space-y-4">
			<div className="flex items-center justify-between gap-3 pb-2">
				<Skeleton className="h-9 w-48" />
				<Skeleton className="h-8 w-24" />
			</div>

			<div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
				<Skeleton className="col-span-2 h-32" />
				<Skeleton className="h-24" />
				<Skeleton className="h-24" />
				<Skeleton className="col-span-2 h-24" />
				<Skeleton className="col-span-2 h-24" />
			</div>

			<Card>
				<CardContent className="space-y-3">
					<Skeleton className="h-5 w-32" />
					<Skeleton className="h-[220px] w-full sm:h-[320px]" />
				</CardContent>
			</Card>

			<div className="space-y-3">
				<Skeleton className="h-6 w-32" />
				<Skeleton className="h-32 w-full" />
			</div>
		</div>
	);
}

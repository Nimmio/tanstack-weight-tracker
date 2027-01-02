import { Card, CardContent } from "#/components/ui/card";
import { Skeleton } from "#/components/ui/skeleton";

/**
 * Loading placeholder that mirrors the dashboard's title, hero card, chart,
 * secondary stats, and recent entries to avoid a layout jump when data arrives.
 *
 * @returns The dashboard skeleton.
 */
export function DashboardSkeleton() {
	return (
		<div className="space-y-3 sm:space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3 pb-2">
				<Skeleton className="h-9 w-64" />
				<Skeleton className="h-10 w-36" />
			</div>

			<div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-4">
				<Skeleton className="h-81 rounded-xl lg:col-span-3 lg:h-auto" />
				<Card className="lg:col-span-4">
					<CardContent className="space-y-3">
						<Skeleton className="h-5 w-32" />
						<Skeleton className="h-[316px] w-full sm:h-[340px]" />
					</CardContent>
				</Card>
				<div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-start-4 lg:row-start-1 lg:grid-cols-1">
					<Skeleton className="h-[138px] rounded-xl lg:h-[125px]" />
					<Skeleton className="h-[138px] rounded-xl lg:h-[125px]" />
				</div>
			</div>

			<div className="space-y-3">
				<Skeleton className="h-6 w-32" />
				<Skeleton className="h-32 w-full" />
			</div>
		</div>
	);
}

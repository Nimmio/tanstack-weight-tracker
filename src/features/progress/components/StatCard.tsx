import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { cn } from "#/lib/utils";

type StatCardProps = {
	label: string;
	value: ReactNode;
	unit?: string;
	hint?: ReactNode;
	icon?: LucideIcon;
	muted?: boolean;
	className?: string;
};

/**
 * Compact dashboard metric card with a label, value, unit, and optional hint.
 *
 * @param props.label - The metric name.
 * @param props.value - The primary value.
 * @param props.unit - Optional unit shown beside the value.
 * @param props.hint - Optional supporting line.
 * @param props.icon - Optional decorative icon.
 * @param props.muted - Renders an empty value in a quieter style.
 * @param props.className - Extra classes for the card.
 * @returns The stat card.
 */
export function StatCard({
	label,
	value,
	unit,
	hint,
	icon: Icon,
	muted = false,
	className,
}: StatCardProps) {
	return (
		<Card className={cn("gap-2 py-4", className)}>
			<CardHeader>
				<CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
					{Icon ? (
						<Icon
							className="size-4 shrink-0 max-[359px]:hidden"
							aria-hidden="true"
						/>
					) : null}
					{label}
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-1">
				<p
					className={cn(
						"flex flex-wrap items-baseline gap-x-1 text-2xl font-semibold tabular-nums",
						muted && "text-base font-medium text-muted-foreground",
					)}
				>
					{value}
					{unit ? (
						<span className="text-sm font-normal text-muted-foreground">
							{unit}
						</span>
					) : null}
				</p>
				{hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
			</CardContent>
		</Card>
	);
}

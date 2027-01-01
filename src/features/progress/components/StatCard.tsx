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
	hero?: boolean;
	className?: string;
	children?: ReactNode;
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
 * @param props.hero - Renders the value at hero size.
 * @param props.className - Extra classes for the card.
 * @param props.children - Additional content under the value.
 * @returns The stat card.
 */
export function StatCard({
	label,
	value,
	unit,
	hint,
	icon: Icon,
	muted = false,
	hero = false,
	className,
	children,
}: StatCardProps) {
	return (
		<Card className={className}>
			<CardHeader className="px-4 pb-1 sm:px-6">
				<CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
					{Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
					{label}
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-1 px-4 sm:px-6">
				<p
					className={cn(
						"font-semibold tabular-nums",
						hero ? "text-4xl" : "text-2xl",
						muted && "text-base font-medium text-muted-foreground",
					)}
				>
					{value}
					{unit ? (
						<span className="ml-1 text-sm font-normal text-muted-foreground">
							{unit}
						</span>
					) : null}
				</p>
				{hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
				{children}
			</CardContent>
		</Card>
	);
}

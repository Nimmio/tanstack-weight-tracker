import { cn } from "cn";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import type { WeightUnit } from "#/features/settings/schemas";
import { formatNumber } from "#/lib/format";
import { toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";

type WeightTableChangeProps = {
	change: number | null;
	unit: WeightUnit;
	/** Adds a visually hidden "Change:" label for places without a column header. */
	withLabel?: boolean;
	className?: string;
};

/**
 * Renders a weight delta with the same arrow and sign logic on desktop rows
 * and mobile cards.
 *
 * @param props.change - Kilogram delta, or null when there is no predecessor.
 * @param props.unit - The user's display unit.
 * @param props.withLabel - Whether to prefix a screen-reader-only label.
 * @param props.className - Optional styling for the surrounding layout.
 * @returns The delta text with an arrow, or an em dash without a predecessor.
 */
export function WeightTableChange({
	change,
	unit,
	withLabel = false,
	className,
}: WeightTableChangeProps) {
	if (change === null) {
		return (
			<span className={cn("tabular-nums", className)}>
				{withLabel ? <span className="sr-only">{m.change()}: </span> : null}—
			</span>
		);
	}

	const magnitude = toDisplay(Math.abs(change), unit);
	const Arrow = change < 0 ? ArrowDown : change > 0 ? ArrowUp : Minus;

	return (
		<span
			className={cn(
				"inline-flex shrink-0 items-center gap-1 tabular-nums",
				className,
			)}
		>
			{withLabel ? <span className="sr-only">{m.change()}: </span> : null}
			<Arrow className="size-3 shrink-0" aria-hidden="true" />
			{change > 0 ? "+" : change < 0 ? "-" : "±"}
			{formatNumber(magnitude)} {unitSymbol(unit)}
		</span>
	);
}

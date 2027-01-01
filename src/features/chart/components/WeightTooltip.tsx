import { formatDate, formatNumber } from "#/lib/format";
import { m } from "#/paraglide/messages";

const MAX_NOTE_LENGTH = 80;

type WeightTooltipDatum = {
	date?: string;
	weight?: number | null;
	weightKg?: number | null;
	/** False when the plotted weight was filled in for a photo-only day. */
	hasWeight?: boolean;
	avg?: number | null;
	note?: string | null;
};

type WeightTooltipPayloadItem = {
	value?: number | string;
	payload?: WeightTooltipDatum;
};

type WeightTooltipContentProps = {
	active?: boolean;
	unit?: string;
	showAverage?: boolean;
	payload?: WeightTooltipPayloadItem[];
};

/**
 * Truncates a note for display inside the chart tooltip.
 *
 * @param note - The raw note text.
 * @returns The trimmed note, shortened to about 80 characters.
 */
function truncateNote(note: string): string {
	const trimmed = note.trim();
	if (trimmed.length <= MAX_NOTE_LENGTH) {
		return trimmed;
	}
	return `${trimmed.slice(0, MAX_NOTE_LENGTH - 1)}…`;
}

/**
 * Tooltip for the weight chart showing the date, weight, and optional note.
 *
 * @param props.active - Whether the tooltip is currently visible.
 * @param props.unit - Display unit symbol.
 * @param props.showAverage - Whether to show the 7-day average row.
 * @param props.payload - Recharts payload for the hovered point.
 * @returns The tooltip content, or null when inactive.
 */
export function WeightTooltipContent({
	active,
	unit,
	showAverage = true,
	payload,
}: WeightTooltipContentProps) {
	const item = payload?.[0];
	const datum = item?.payload;
	if (!active || !datum) {
		return null;
	}

	const weight =
		datum.hasWeight === false
			? null
			: typeof datum.weight === "number"
				? datum.weight
				: typeof item?.value === "number"
					? item.value
					: null;
	const average = typeof datum.avg === "number" ? datum.avg : null;
	const note = datum.note?.trim();

	return (
		<div className="grid gap-1 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
			{datum.date ? (
				<p className="font-medium">{formatDate(datum.date, "long")}</p>
			) : null}
			{weight !== null ? (
				<p className="font-mono font-medium tabular-nums text-foreground">
					{`${formatNumber(weight)}${unit ? ` ${unit}` : ""}`}
				</p>
			) : null}
			{showAverage && average !== null ? (
				<p className="font-mono tabular-nums text-muted-foreground">
					{m.chart_average_tooltip({
						value: formatNumber(average),
						unit: unit ?? "",
					})}
				</p>
			) : null}
			{note ? (
				<p className="max-w-[220px] break-words text-muted-foreground">
					{truncateNote(note)}
				</p>
			) : null}
		</div>
	);
}

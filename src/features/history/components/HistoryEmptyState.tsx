import { Button } from "#/components/ui/button";
import { AddWeightButton } from "#/features/weights/components/AddWeightButton";
import { m } from "#/paraglide/messages";

type HistoryEmptyStateProps = {
	/** True when entries exist but the active month filter hides them all. */
	filterActive: boolean;
	/** Clears the month filter. */
	onResetFilter: () => void;
};

/**
 * Empty history state. Distinguishes a filtered-empty month (with a reset
 * action) from a completely empty history (with a first-entry CTA).
 *
 * @param props.filterActive - Whether a month filter is hiding existing entries.
 * @param props.onResetFilter - Resets the month filter.
 * @returns The empty state panel.
 */
export function HistoryEmptyState({
	filterActive,
	onResetFilter,
}: HistoryEmptyStateProps) {
	return (
		<div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
			<p>{filterActive ? m.history_empty() : m.no_entries_yet()}</p>
			{filterActive ? (
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={onResetFilter}
				>
					{m.reset_filter()}
				</Button>
			) : (
				<AddWeightButton />
			)}
		</div>
	);
}

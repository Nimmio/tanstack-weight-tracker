import { AlertCircle } from "lucide-react";
import { Button } from "#/components/ui/button";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages";

type QueryErrorAlertProps = {
	onRetry: () => void;
	/** Disables the retry action while any related query refetches. */
	retrying?: boolean;
	/** Renders a compact inline banner instead of the full-page block. */
	compact?: boolean;
	/** Overrides the generic error text. */
	message?: string;
	className?: string;
};

/**
 * Error state for failed data queries with a guarded retry action.
 *
 * @param props.onRetry - Refetches the failed queries.
 * @param props.retrying - Whether a retry is already in flight.
 * @param props.compact - Uses an inline layout that does not block content.
 * @param props.message - Replaces the generic error text.
 * @param props.className - Extra classes for the container.
 * @returns The alert element.
 */
export function QueryErrorAlert({
	onRetry,
	retrying = false,
	compact = false,
	message,
	className,
}: QueryErrorAlertProps) {
	return (
		<div
			role="alert"
			className={cn(
				"rounded-lg border border-dashed",
				compact
					? "flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
					: "flex flex-col items-center gap-3 p-8 text-center",
				className,
			)}
		>
			<p className={cn("flex items-center gap-2", !compact && "font-medium")}>
				<AlertCircle
					className={cn(
						"shrink-0 text-destructive",
						compact ? "size-4" : "size-5",
					)}
					aria-hidden="true"
				/>
				{message ?? m.query_error()}
			</p>
			<Button
				type="button"
				variant="outline"
				size={compact ? "sm" : "default"}
				disabled={retrying}
				onClick={onRetry}
			>
				{m.retry()}
			</Button>
		</div>
	);
}

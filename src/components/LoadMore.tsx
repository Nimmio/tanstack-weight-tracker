import { useEffect, useRef } from "react";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages";

type LoadMoreProps = {
	/** Localized "N loaded" text, announced politely to screen readers. */
	status: string;
	/** True while the server reports a next cursor. */
	hasMore: boolean;
	/** True while the next page request is in flight. */
	isFetching: boolean;
	/**
	 * True after the next page failed. Shows the error, turns the button into a
	 * retry, and pauses the sentinel so a failing request is not repeated.
	 */
	isError?: boolean;
	onLoadMore: () => void;
};

/**
 * "Load more" control with an intersection sentinel. The button stays mounted
 * (and keeps keyboard focus) while a page loads; it only disappears once the
 * server reports no further pages, in which case focus moves to the live
 * status so keyboard users are not dropped to the document body.
 *
 * @param props.status - Localized text with the number of loaded items.
 * @param props.hasMore - Whether another page exists.
 * @param props.isFetching - Whether a next page is loading.
 * @param props.isError - Whether the last next-page request failed.
 * @param props.onLoadMore - Requests the next page.
 * @returns The pagination controls.
 */
export function LoadMore({
	status,
	hasMore,
	isFetching,
	isError = false,
	onLoadMore,
}: LoadMoreProps) {
	const buttonRef = useRef<HTMLButtonElement>(null);
	const statusRef = useRef<HTMLParagraphElement>(null);
	const buttonFocusedRef = useRef(false);
	const sentinelRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!hasMore || isError) return;
		const sentinel = sentinelRef.current;
		if (!sentinel || typeof IntersectionObserver === "undefined") return;

		const observer = new IntersectionObserver(
			(entries) => {
				if (!isFetching && entries.some((entry) => entry.isIntersecting)) {
					onLoadMore();
				}
			},
			{ rootMargin: "200px" },
		);
		observer.observe(sentinel);
		return () => observer.disconnect();
	}, [hasMore, isError, isFetching, onLoadMore]);

	useEffect(() => {
		if (!hasMore && buttonFocusedRef.current) {
			// The button unmounts after the final page; keep focus in the section.
			buttonFocusedRef.current = false;
			statusRef.current?.focus();
		}
	}, [hasMore]);

	return (
		<div className="space-y-2 pt-1">
			{hasMore && isError ? (
				<p role="alert" className="text-center text-sm text-destructive">
					{m.query_error()}
				</p>
			) : null}
			{hasMore ? (
				<div className="flex justify-center">
					<Button
						ref={buttonRef}
						type="button"
						variant="outline"
						size="sm"
						aria-busy={isFetching}
						onClick={() => {
							if (!isFetching) onLoadMore();
						}}
						onFocus={() => {
							buttonFocusedRef.current = true;
						}}
						onBlur={() => {
							buttonFocusedRef.current = false;
						}}
					>
						{isFetching ? m.loading() : isError ? m.retry() : m.load_more()}
					</Button>
				</div>
			) : null}
			<p
				ref={statusRef}
				tabIndex={-1}
				aria-live="polite"
				className="text-center text-xs text-muted-foreground focus:outline-none"
			>
				{status}
			</p>
			{/* Invisible trigger for loading the next page as the user scrolls. */}
			<div ref={sentinelRef} aria-hidden="true" className="h-px" />
		</div>
	);
}

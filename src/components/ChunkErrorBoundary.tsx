import { AlertCircle, RotateCw } from "lucide-react";
import { Component, Fragment, type ReactNode } from "react";
import { Button } from "#/components/ui/button";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages";

type ChunkErrorBoundaryProps = {
	children: ReactNode;
	className?: string;
};

type ChunkErrorBoundaryState = {
	hasError: boolean;
	/** Bumped on retry so the children remount instead of reusing failed state. */
	attempt: number;
};

/**
 * Local error boundary for lazily loaded sections. A failed chunk request
 * (offline or a stale deploy) should only replace its own card with a compact
 * retry state instead of letting the root error page take over the app.
 */
export class ChunkErrorBoundary extends Component<
	ChunkErrorBoundaryProps,
	ChunkErrorBoundaryState
> {
	state: ChunkErrorBoundaryState = { hasError: false, attempt: 0 };

	static getDerivedStateFromError(): Partial<ChunkErrorBoundaryState> {
		return { hasError: true };
	}

	private readonly handleRetry = () => {
		this.setState((state) => ({
			hasError: false,
			attempt: state.attempt + 1,
		}));
	};

	render() {
		if (this.state.hasError) {
			return (
				<div
					role="alert"
					className={cn(
						"flex flex-col items-center gap-3 rounded-lg border border-dashed p-6 text-center",
						this.props.className,
					)}
				>
					<p className="flex items-center gap-2 text-sm font-medium">
						<AlertCircle
							className="size-4 shrink-0 text-destructive"
							aria-hidden="true"
						/>
						{m.chunk_error_title()}
					</p>
					<p className="max-w-sm text-sm text-muted-foreground">
						{m.chunk_error_body()}
					</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={this.handleRetry}
					>
						<RotateCw className="size-4" aria-hidden="true" />
						{m.retry()}
					</Button>
				</div>
			);
		}

		// Remounting children on retry is required when the failed component
		// kept state (or a rejected lazy promise) from the first render attempt.
		return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
	}
}

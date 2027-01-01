import { createFileRoute } from "@tanstack/react-router";
import { HistoryPage } from "#/features/history/components/HistoryPage";
import {
	weightMonthsQueryOptions,
	weightsPageQueryOptions,
} from "#/features/weights/queries";
import { m } from "#/paraglide/messages";

export const Route = createFileRoute("/_authed/history")({
	loader: async ({ context }) => {
		// Prefetch the first page and month options so the initial render has
		// content without a client-side loading flash.
		await Promise.all([
			context.queryClient.prefetchInfiniteQuery(
				weightsPageQueryOptions(context.user.id, { order: "desc" }),
			),
			context.queryClient.prefetchQuery(
				weightMonthsQueryOptions(context.user.id),
			),
		]);
	},
	head: () => ({ meta: [{ title: m.title_history() }] }),
	component: HistoryPage,
});

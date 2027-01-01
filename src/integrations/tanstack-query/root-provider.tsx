import { QueryClient } from "@tanstack/react-query";

/**
 * Creates the per-request TanStack Query client. Feature queries override the
 * defaults only when they need a shorter freshness window (for example photo
 * URLs, which expire after five minutes).
 *
 * @returns The router context with its query client.
 */
export function getContext() {
	const queryClient = new QueryClient({
		defaultOptions: {
			queries: {
				staleTime: 60_000,
				// Refetch when the user returns to the tab so entries changed on
				// another device and short-lived photo URLs stay fresh.
				refetchOnWindowFocus: true,
			},
		},
	});

	return {
		queryClient,
	};
}
export default function TanstackQueryProvider() {}

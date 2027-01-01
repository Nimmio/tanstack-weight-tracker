import {
	infiniteQueryOptions,
	queryOptions,
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { authClient } from "#/lib/auth-client";
import type {
	CreateWeightInput,
	ImportWeightsInput,
	UpdateWeightInput,
} from "./schemas";
import {
	createWeight,
	importWeights,
	listWeightMonths,
	listWeights,
	listWeightsPage,
	removeWeight,
	updateWeight,
} from "./server/weights";

/** Parameters for one cursor-paginated view of the weight history. */
export type WeightsPageParams = {
	/** `YYYY-MM` month key, or undefined for the full history. */
	month?: string;
	order: "asc" | "desc";
};

/** Query keys always include the user ID to prevent cross-user cache reuse. */
export const weightsKeys = {
	all: ["weights"] as const,
	/**
	 * Prefix for every per-user weight query (list, months, pages, stats,
	 * range). Mutations invalidate this prefix so all derived views refresh.
	 */
	list: (userId: string) => [...weightsKeys.all, userId] as const,
	months: (userId: string) => [...weightsKeys.all, userId, "months"] as const,
	page: (userId: string, params: WeightsPageParams) =>
		[
			...weightsKeys.all,
			userId,
			"page",
			{ month: params.month ?? null, order: params.order },
		] as const,
};

/**
 * Query options for a user's weight entries.
 *
 * @param userId - The signed-in user's ID.
 * @returns TanStack Query options.
 */
export function weightsQueryOptions(userId: string) {
	return queryOptions({
		queryKey: weightsKeys.list(userId),
		queryFn: () => listWeights(),
		staleTime: 30_000,
	});
}

/**
 * Loads the signed-in user's weight entries.
 *
 * @returns The weights query.
 */
export function useWeights() {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useQuery({
		...weightsQueryOptions(userId ?? "anonymous"),
		enabled: Boolean(userId),
	});
}

/**
 * Infinite query options for the history page. `previousWeightKg` comes from
 * the server's full-history lookup, so deltas stay correct across page and
 * month boundaries.
 *
 * Window-focus refetches are disabled: an infinite query would otherwise
 * re-fetch every loaded page on focus. Mutations already invalidate the
 * prefix and refresh what is on screen.
 *
 * @param userId - The signed-in user's ID.
 * @param params - Month filter and sort order.
 * @returns TanStack Query infinite options.
 */
export function weightsPageQueryOptions(
	userId: string,
	params: WeightsPageParams,
) {
	return infiniteQueryOptions({
		queryKey: weightsKeys.page(userId, params),
		queryFn: ({ pageParam }) =>
			listWeightsPage({
				data: {
					cursor: pageParam ?? undefined,
					month: params.month,
					order: params.order,
				},
			}),
		initialPageParam: null as string | null,
		getNextPageParam: (lastPage) => lastPage.nextCursor,
		staleTime: 30_000,
		refetchOnWindowFocus: false,
	});
}

/**
 * Loads one cursor-paginated view of the signed-in user's history.
 *
 * @param params - Month filter and sort order.
 * @returns The infinite weights query.
 */
export function useWeightsPage(params: WeightsPageParams) {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useInfiniteQuery({
		...weightsPageQueryOptions(userId ?? "anonymous", params),
		enabled: Boolean(userId),
	});
}

/**
 * Query options for the distinct `YYYY-MM` months with entries.
 *
 * @param userId - The signed-in user's ID.
 * @returns TanStack Query options.
 */
export function weightMonthsQueryOptions(userId: string) {
	return queryOptions({
		queryKey: weightsKeys.months(userId),
		queryFn: () => listWeightMonths(),
		staleTime: 30_000,
	});
}

/**
 * Loads the signed-in user's months with at least one entry, newest first.
 *
 * @returns The months query.
 */
export function useWeightMonths() {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useQuery({
		...weightMonthsQueryOptions(userId ?? "anonymous"),
		enabled: Boolean(userId),
	});
}

/**
 * Creates a weight entry and refreshes the list.
 *
 * @returns A TanStack mutation.
 */
export function useCreateWeight() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: (input: CreateWeightInput) => createWeight({ data: input }),
		onSuccess: async () => {
			if (userId) {
				await queryClient.invalidateQueries({
					queryKey: weightsKeys.list(userId),
					exact: false,
				});
			}
		},
	});
}

/**
 * Updates a weight entry and refreshes the list.
 *
 * @returns A TanStack mutation.
 */
export function useUpdateWeight() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: (input: UpdateWeightInput) => updateWeight({ data: input }),
		onSuccess: async () => {
			if (userId) {
				await queryClient.invalidateQueries({
					queryKey: weightsKeys.list(userId),
					exact: false,
				});
			}
		},
	});
}

/**
 * Imports validated CSV rows and refreshes the user's weight list.
 *
 * @returns A TanStack mutation.
 */
export function useImportWeights() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: (input: ImportWeightsInput) => importWeights({ data: input }),
		onSuccess: async () => {
			if (userId) {
				await queryClient.invalidateQueries({
					queryKey: weightsKeys.list(userId),
					exact: false,
				});
			}
		},
	});
}

/**
 * Deletes a weight entry and refreshes the list.
 *
 * @returns A TanStack mutation.
 */
export function useRemoveWeight() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: (id: string) => removeWeight({ data: { id } }),
		onSuccess: async () => {
			if (userId) {
				await queryClient.invalidateQueries({
					queryKey: weightsKeys.list(userId),
					exact: false,
				});
			}
		},
	});
}

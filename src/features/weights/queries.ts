import {
	queryOptions,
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
	listWeights,
	removeWeight,
	updateWeight,
} from "./server/weights";

/** Query keys always include the user ID to prevent cross-user cache reuse. */
export const weightsKeys = {
	all: ["weights"] as const,
	list: (userId: string) => [...weightsKeys.all, userId] as const,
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
				});
			}
		},
	});
}

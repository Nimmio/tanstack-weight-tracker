import {
	queryOptions,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { authClient } from "#/lib/auth-client";
import type { SaveMeasurementInput } from "./schemas";
import {
	getMeasurements,
	removeMeasurement,
	saveMeasurement,
} from "./server/measurements";

/** Cache keys include the user ID to prevent cross-user reuse. */
export const measurementsKeys = {
	all: ["measurements"] as const,
	list: (userId: string) => [...measurementsKeys.all, userId] as const,
};

/**
 * Query options for a user's measurements.
 *
 * @param userId - Signed-in user ID.
 * @returns TanStack Query options.
 */
export function measurementsQueryOptions(userId: string) {
	return queryOptions({
		queryKey: measurementsKeys.list(userId),
		queryFn: () => getMeasurements(),
		staleTime: 30_000,
	});
}

/**
 * Loads the signed-in user's measurements.
 *
 * @returns The measurements query.
 */
export function useMeasurements() {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;
	return useQuery({
		...measurementsQueryOptions(userId ?? "anonymous"),
		enabled: Boolean(userId),
	});
}

/**
 * Saves a measurement and invalidates the user's list.
 *
 * @returns A TanStack mutation.
 */
export function useSaveMeasurement() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;
	return useMutation({
		mutationFn: (input: SaveMeasurementInput) =>
			saveMeasurement({ data: input }),
		onSuccess: async () => {
			if (userId) {
				await queryClient.invalidateQueries({
					queryKey: measurementsKeys.list(userId),
				});
			}
		},
	});
}

/**
 * Deletes a measurement and invalidates the user's list.
 *
 * @returns A TanStack mutation.
 */
export function useRemoveMeasurement() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;
	return useMutation({
		mutationFn: (id: string) => removeMeasurement({ data: { id } }),
		onSuccess: async () => {
			if (userId) {
				await queryClient.invalidateQueries({
					queryKey: measurementsKeys.list(userId),
				});
			}
		},
	});
}

import {
	queryOptions,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { authClient } from "#/lib/auth-client";
import type {
	UpdateHeightInput,
	UpdateLocaleInput,
	UpdateSectionsInput,
	UpdateSettingsInput,
	UpdateWeeklySummaryInput,
	WeightUnit,
} from "./schemas";
import {
	getSettings,
	updateHeight,
	updateLocale,
	updateSections,
	updateSettings,
	updateWeeklySummary,
} from "./server/settings";

/** Cache keys include the user ID so data never crosses sessions. */
export const settingsKeys = {
	all: ["settings"] as const,
	detail: (userId: string) => [...settingsKeys.all, userId] as const,
};

/**
 * Query options for the current user's settings.
 *
 * @param userId - The signed-in user's ID.
 * @returns TanStack Query options.
 */
export function settingsQueryOptions(userId: string) {
	return queryOptions({
		queryKey: settingsKeys.detail(userId),
		queryFn: () => getSettings(),
		staleTime: 60_000,
	});
}

/**
 * Loads the signed-in user's settings.
 *
 * @returns The settings query.
 */
export function useSettings() {
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useQuery({
		...settingsQueryOptions(userId ?? "anonymous"),
		enabled: Boolean(userId),
	});
}

/**
 * Returns the user's preferred weight unit, defaulting to kilograms while
 * settings load.
 *
 * @returns "KG" or "LB".
 */
export function useWeightUnit(): WeightUnit {
	return useSettings().data?.weightUnit ?? "KG";
}

/**
 * Updates the signed-in user's unit and refreshes the settings cache.
 *
 * @returns A TanStack mutation.
 */
export function useUpdateWeightUnit() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: (input: UpdateSettingsInput) => updateSettings({ data: input }),
		onSuccess: async (data) => {
			if (userId) {
				queryClient.setQueryData(settingsKeys.detail(userId), data);
			}
			await queryClient.invalidateQueries({ queryKey: settingsKeys.all });
		},
	});
}

/**
 * Saves or clears the signed-in user's optional height and refreshes settings.
 *
 * @returns A TanStack mutation.
 */
export function useUpdateHeight() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: (input: UpdateHeightInput) => updateHeight({ data: input }),
		onSuccess: async (data) => {
			if (userId) {
				queryClient.setQueryData(settingsKeys.detail(userId), data);
			}
			await queryClient.invalidateQueries({ queryKey: settingsKeys.all });
		},
	});
}

const SECTIONS_MUTATION_KEY = ["settings", "sections"] as const;

/**
 * Shows or hides optional sections. The cache changes right away, so a switch
 * reacts immediately; a failed save restores the stored settings.
 *
 * @returns A TanStack mutation.
 */
export function useUpdateSections() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationKey: SECTIONS_MUTATION_KEY,
		mutationFn: (input: UpdateSectionsInput) => updateSections({ data: input }),
		onMutate: async (input) => {
			if (!userId) return;
			const { queryKey } = settingsQueryOptions(userId);
			await queryClient.cancelQueries({ queryKey });
			queryClient.setQueryData(queryKey, (current) =>
				current ? { ...current, ...input } : current,
			);
		},
		onSettled: async () => {
			// Wait for the last of several quick changes, so a refetch cannot show a
			// state from before the later ones were saved.
			if (queryClient.isMutating({ mutationKey: SECTIONS_MUTATION_KEY }) > 1) {
				return;
			}
			await queryClient.invalidateQueries({ queryKey: settingsKeys.all });
		},
	});
}

/**
 * Persists the signed-in user's language preference in the background. The UI
 * applies locale changes immediately, so callers should not await this.
 *
 * @returns A TanStack mutation.
 */
export function useUpdateLocale() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: (input: UpdateLocaleInput) => updateLocale({ data: input }),
		onSuccess: async (data) => {
			if (userId) {
				queryClient.setQueryData(settingsKeys.detail(userId), data);
			}
			await queryClient.invalidateQueries({ queryKey: settingsKeys.all });
		},
	});
}

/**
 * Toggles the signed-in user's weekly summary email preference.
 *
 * @returns A TanStack mutation.
 */
export function useUpdateWeeklySummary() {
	const queryClient = useQueryClient();
	const { data: session } = authClient.useSession();
	const userId = session?.user.id;

	return useMutation({
		mutationFn: (input: UpdateWeeklySummaryInput) =>
			updateWeeklySummary({ data: input }),
		onSuccess: async (data) => {
			if (userId) {
				queryClient.setQueryData(settingsKeys.detail(userId), data);
			}
			await queryClient.invalidateQueries({ queryKey: settingsKeys.all });
		},
	});
}

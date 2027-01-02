import type { GoalDto } from "#/features/goal/server/goal.repo";
import type { MeasurementDto } from "#/features/measurements/server/measurements.repo";
import type { PhotoDto } from "#/features/photos/server/photos.repo";
import type { getSettings } from "#/features/settings/server/settings";
import type { WeightEntryDto } from "#/features/weights/server/weights.repo";
import { createSampleState } from "./sample-data";
import type { SampleFigure } from "./sample-figure";

/** A photo row. Uploaded photos have no `sample`; their file is in memory. */
export type DemoPhoto = PhotoDto & { sample: SampleFigure | null };

/** Settings without the timestamps, which JSON cannot store as dates. */
export type DemoSettings = Omit<
	Awaited<ReturnType<typeof getSettings>>,
	"createdAt" | "updatedAt"
>;

/** Everything the server would keep for the demo account. */
export type DemoState = {
	userName: string;
	settings: DemoSettings;
	/** Newest first. */
	goals: GoalDto[];
	weights: WeightEntryDto[];
	photos: DemoPhoto[];
	measurements: MeasurementDto[];
};

/** Change the number when the shape of {@link DemoState} changes. */
export const STORAGE_KEY = "weight-tracker-demo.state.v1";

const listeners = new Set<() => void>();
let state: DemoState | undefined;

/**
 * Reads the changes saved in this browser tab. Uploaded photos are only kept in
 * memory, so their rows were left out when saving.
 *
 * @returns The saved state, or null when there is none.
 */
function readSaved(): DemoState | null {
	try {
		const saved = window.sessionStorage.getItem(STORAGE_KEY);
		return saved ? (JSON.parse(saved) as DemoState) : null;
	} catch {
		return null;
	}
}

/**
 * Returns the current demo data. It must not be changed directly.
 *
 * @returns The state, loaded or created on first use.
 */
export function readState(): DemoState {
	state ??= readSaved() ?? createSampleState();
	return state;
}

/**
 * Changes the demo data. When `change` throws, nothing is changed, like in a
 * database transaction.
 *
 * @param change - Edits the draft and may return a result.
 * @returns The result of `change`.
 */
export function updateState<T>(change: (draft: DemoState) => T): T {
	const draft = structuredClone(readState());
	const result = change(draft);
	state = draft;
	try {
		window.sessionStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({
				...draft,
				photos: draft.photos.filter((photo) => photo.sample),
			}),
		);
	} catch {
		// Without storage the changes last until the next reload.
	}
	for (const listener of listeners) listener();
	return result;
}

/** Discards every change and creates fresh sample data. */
export function resetState(): void {
	try {
		window.sessionStorage.removeItem(STORAGE_KEY);
	} catch {
		// Nothing was stored.
	}
	state = createSampleState();
	for (const listener of listeners) listener();
}

/**
 * Forgets the data in memory, as a page reload does.
 */
export function reloadState(): void {
	state = undefined;
}

/**
 * Calls a listener after every change.
 *
 * @param listener - The callback.
 * @returns A function that removes the listener.
 */
export function subscribeState(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

import { useCallback, useRef } from "react";

/** Minimum time between two recoveries for one photo; below the URL lifetime. */
export const URL_RECOVERY_INTERVAL_MS = 4 * 60 * 1000;

/**
 * Requests fresh signed URLs when an image fails to load, which normally means
 * that its URL has expired. Simultaneous failures share one request, and each
 * photo triggers at most one per interval, so an image that is really broken
 * cannot cause a refetch loop.
 *
 * @param refetch - Reloads the query that supplies the image URLs.
 * @returns An image error handler that takes the photo ID.
 */
export function usePhotoUrlRecovery(refetch: () => Promise<unknown>) {
	const attemptsRef = useRef(new Map<string, number>());
	const inFlightRef = useRef(false);

	return useCallback(
		(photoId: string) => {
			const now = Date.now();
			const last = attemptsRef.current.get(photoId);
			if (last !== undefined && now - last < URL_RECOVERY_INTERVAL_MS) return;
			// Record it even when a request is running: that request covers it.
			attemptsRef.current.set(photoId, now);
			if (inFlightRef.current) return;
			inFlightRef.current = true;
			const done = () => {
				inFlightRef.current = false;
			};
			void refetch().then(done, done);
		},
		[refetch],
	);
}

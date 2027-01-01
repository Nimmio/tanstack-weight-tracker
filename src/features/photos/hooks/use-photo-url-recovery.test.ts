import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	URL_RECOVERY_INTERVAL_MS,
	usePhotoUrlRecovery,
} from "./use-photo-url-recovery";

describe("usePhotoUrlRecovery", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("shares one request and does not loop on broken images", async () => {
		const refetch = vi.fn().mockResolvedValue(undefined);
		const { result } = renderHook(() => usePhotoUrlRecovery(refetch));

		await act(async () => {
			result.current("photo-1");
			result.current("photo-2");
		});
		expect(refetch).toHaveBeenCalledOnce();

		// Both still fail with their fresh URLs.
		await act(async () => {
			result.current("photo-1");
			result.current("photo-2");
		});
		expect(refetch).toHaveBeenCalledOnce();

		vi.advanceTimersByTime(URL_RECOVERY_INTERVAL_MS);
		await act(async () => result.current("photo-1"));
		expect(refetch).toHaveBeenCalledTimes(2);
	});
});

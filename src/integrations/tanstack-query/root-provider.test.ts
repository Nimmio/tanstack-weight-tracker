import { describe, expect, it } from "vitest";
import { getContext } from "./root-provider";

describe("getContext", () => {
	it("defaults queries to a 60 second stale time and refetches on window focus", () => {
		const { queryClient } = getContext();
		const defaults = queryClient.getDefaultOptions().queries;

		expect(defaults?.staleTime).toBe(60_000);
		expect(defaults?.refetchOnWindowFocus).toBe(true);
	});
});

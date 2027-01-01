// @vitest-environment node
import { describe, expect, it } from "vitest";
import { blockedCrossSiteRequest } from "./-export-guard";

describe("blockedCrossSiteRequest", () => {
	it("allows same-origin, none, and missing headers", () => {
		for (const site of ["same-origin", "none", "SAME-ORIGIN", ""]) {
			const headers =
				site === "" ? new Headers() : new Headers({ "sec-fetch-site": site });
			expect(blockedCrossSiteRequest(headers)).toBeNull();
		}
	});

	it("blocks cross-site and same-site requests", async () => {
		for (const site of ["cross-site", "same-site"]) {
			const response = blockedCrossSiteRequest(
				new Headers({ "sec-fetch-site": site }),
			);
			expect(response?.status).toBe(403);
			expect(await response?.json()).toEqual({
				error: "Cross-site request blocked",
			});
		}
	});
});

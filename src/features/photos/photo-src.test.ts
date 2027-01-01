import { describe, expect, it } from "vitest";
import { photoThumbSrc } from "./photo-src";

describe("photoThumbSrc", () => {
	it("prefers the thumbnail", () => {
		expect(photoThumbSrc({ url: "full", thumbUrl: "thumb" })).toBe("thumb");
	});

	it("falls back to the original when there is no thumbnail", () => {
		expect(photoThumbSrc({ url: "full" })).toBe("full");
		expect(photoThumbSrc({ url: "full", thumbUrl: null })).toBe("full");
	});
});

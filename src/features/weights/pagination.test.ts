import { describe, expect, it } from "vitest";
import {
	decodeWeightCursor,
	encodeWeightCursor,
	type WeightCursor,
} from "./pagination";

const cursor: WeightCursor = {
	date: "2026-01-15",
	id: "clx123abc_-",
};

describe("weight pagination cursor", () => {
	it("round-trips a cursor through an opaque base64url token", () => {
		const token = encodeWeightCursor(cursor);

		expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
		expect(token).not.toContain("=");
		expect(decodeWeightCursor(token)).toEqual(cursor);
	});

	it("rejects empty, oversized, and non-base64url tokens", () => {
		expect(decodeWeightCursor("")).toBeNull();
		expect(decodeWeightCursor("a".repeat(513))).toBeNull();
		expect(decodeWeightCursor("%%%not-base64%%%")).toBeNull();
		expect(decodeWeightCursor("has space")).toBeNull();
	});

	it("rejects tokens that do not decode to a valid JSON cursor", () => {
		expect(decodeWeightCursor(btoa("not json"))).toBeNull();
		expect(decodeWeightCursor(btoa("null"))).toBeNull();
		expect(decodeWeightCursor(btoa("[]"))).toBeNull();
		expect(
			decodeWeightCursor(btoa(JSON.stringify({ date: 1, id: "x" }))),
		).toBeNull();
		expect(
			decodeWeightCursor(btoa(JSON.stringify({ date: "2026-01-01" }))),
		).toBeNull();
	});

	it("rejects cursors with invalid date or id fields", () => {
		expect(
			decodeWeightCursor(
				btoa(JSON.stringify({ date: "2026-02-30", id: "entry-a" })),
			),
		).toBeNull();
		expect(
			decodeWeightCursor(btoa(JSON.stringify({ date: "2026-01-01", id: "" }))),
		).toBeNull();
		expect(
			decodeWeightCursor(
				btoa(JSON.stringify({ date: "2026-01-01", id: "x".repeat(65) })),
			),
		).toBeNull();
		expect(
			decodeWeightCursor(
				btoa(JSON.stringify({ date: "2026-01-01", id: "bad id!" })),
			),
		).toBeNull();
	});
});

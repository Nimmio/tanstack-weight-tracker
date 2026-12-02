import { describe, expect, it } from "vitest";
import { buildCsv } from "./csv";

describe("buildCsv", () => {
	it("neutralizes formulas in the note column", () => {
		expect(buildCsv([["note"], ["=1+1"]])).toBe('"note"\n"\'=1+1"');
	});

	it("leaves plain notes unchanged", () => {
		expect(buildCsv([["note"], ["plain text"]])).toBe('"note"\n"plain text"');
	});

	it("still doubles quotes inside a cell", () => {
		expect(buildCsv([["note"], ['say "hi"']])).toBe('"note"\n"say ""hi"""');
	});

	it("does not touch date or numeric columns", () => {
		expect(
			buildCsv([
				["date", "weight", "note"],
				["-2026-01-01", "-1.5", "x"],
			]),
		).toBe('"date","weight","note"\n"-2026-01-01","-1.5","x"');
	});

	it("does nothing when there is no note column", () => {
		expect(buildCsv([["date"], ["=1+1"]])).toBe('"date"\n"=1+1"');
	});
});

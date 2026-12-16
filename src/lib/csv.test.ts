import { describe, expect, it } from "vitest";
import { buildCsv, parseCsv } from "./csv";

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

describe("parseCsv", () => {
	it("parses quoted fields, escaped quotes, and embedded newlines", () => {
		expect(
			parseCsv(
				'date,weight,note\r\n2026-01-01,72.4,"Morning, after ""run"""\r\n2026-01-02,72,"Line 1\nLine 2"\r\n',
			),
		).toEqual([
			["date", "weight", "note"],
			["2026-01-01", "72.4", 'Morning, after "run"'],
			["2026-01-02", "72", "Line 1\nLine 2"],
		]);
	});

	it("detects semicolon separators", () => {
		expect(parseCsv("date;weight;note\n2026-01-01;72,4;Home")).toEqual([
			["date", "weight", "note"],
			["2026-01-01", "72,4", "Home"],
		]);
	});

	it("strips a leading BOM", () => {
		expect(parseCsv("\uFEFFdate,weight\n2026-01-01,72")).toEqual([
			["date", "weight"],
			["2026-01-01", "72"],
		]);
	});

	it("strips the export formula guard prefix", () => {
		expect(parseCsv("date,weight,note\n2026-01-01,72,'=1+1")).toEqual([
			["date", "weight", "note"],
			["2026-01-01", "72", "=1+1"],
		]);
		expect(parseCsv("date,weight,note\n2026-01-01,72,'plain")).toEqual([
			["date", "weight", "note"],
			["2026-01-01", "72", "'plain"],
		]);
	});

	it("handles empty input and empty cells", () => {
		expect(parseCsv("")).toEqual([]);
		expect(parseCsv("\n")).toEqual([[""]]);
		expect(parseCsv("a,,c")).toEqual([["a", "", "c"]]);
	});

	it("round-trips exported CSV", () => {
		const rows = [
			["date", "weight (kg)", "note"],
			["2026-01-01", "72.4", '=SUM(A1), "quoted"\nnext line'],
		];
		expect(parseCsv(buildCsv(rows))).toEqual([
			["date", "weight (kg)", "note"],
			["2026-01-01", "72.4", '=SUM(A1), "quoted"\nnext line'],
		]);
	});
});

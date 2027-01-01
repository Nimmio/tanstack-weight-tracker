import { describe, expect, it } from "vitest";
import { buildCsv } from "#/lib/csv";
import { buildWeightCsvRows } from "#/lib/weight-csv";
import { detectImportUnit, parseWeightImportCsv } from "./import";
import { MAX_IMPORT_ROWS } from "./schemas";

describe("parseWeightImportCsv", () => {
	it("parses valid rows with decimal commas and notes", () => {
		const result = parseWeightImportCsv(
			"date;weight;note\n2026-01-02;72,4;Morning\n",
			"KG",
		);

		expect(result.errors).toEqual([]);
		expect(result.valid).toEqual([
			{ date: "2026-01-02", weightKg: 72.4, note: "Morning" },
		]);
	});

	it("parses export headers and converts pounds to kilograms", () => {
		const result = parseWeightImportCsv(
			'date,weight (lb),note\n2026-01-02,150,"Morning"\n',
			"LB",
		);

		expect(result.errors).toEqual([]);
		expect(result.valid[0]).toMatchObject({
			date: "2026-01-02",
			note: "Morning",
		});
		expect(result.valid[0]?.weightKg).toBe(68.04);
	});

	it("rounds kg and lb conversions to database precision", () => {
		const kg = parseWeightImportCsv("date,weight\n2026-01-01,72.456\n", "KG");
		expect(kg.valid[0]?.weightKg).toBe(72.46);

		const lb = parseWeightImportCsv("date,weight\n2026-01-01,150.00\n", "LB");
		expect(lb.valid[0]?.weightKg).toBe(68.04);
	});

	it("accepts semicolon files, decimal commas, and unambiguous dates", () => {
		const result = parseWeightImportCsv(
			"date;weight;note\n02.01.2026;72,4;Home\n01/13/2026;71,5;Gym\n",
			"KG",
		);

		expect(result.errors).toEqual([]);
		expect(result.valid).toEqual([
			{ date: "2026-01-02", weightKg: 72.4, note: "Home" },
			{ date: "2026-01-13", weightKg: 71.5, note: "Gym" },
		]);
	});

	it("rejects ambiguous slash dates", () => {
		const result = parseWeightImportCsv("date,weight\n03/04/2026,72\n", "KG");

		expect(result.valid).toEqual([]);
		expect(result.errors).toEqual([
			{ line: 2, reason: "Ambiguous date format" },
		]);
	});

	it("reports bad rows with line numbers while keeping good rows", () => {
		const result = parseWeightImportCsv(
			[
				"date,weight,note",
				"2026-01-01,72,ok",
				"2026-02-30,72,bad date",
				"2026-01-03,10,too light",
				"2026-01-04,,missing weight",
				"2026-01-05,72,duplicate date",
				"2026-01-05,73,duplicate date again",
				"2999-01-01,72,future",
			].join("\n"),
			"KG",
		);

		expect(result.valid.map((entry) => entry.date)).toEqual([
			"2026-01-01",
			"2026-01-05",
		]);
		expect(result.errors).toEqual([
			{ line: 3, reason: "Enter a valid date" },
			{ line: 4, reason: "Weight must be at least 20 kg" },
			{ line: 5, reason: "Missing weight" },
			{ line: 7, reason: "Duplicate date in file" },
			{ line: 8, reason: "Date cannot be in the future" },
		]);
	});

	it("rejects missing values, bad headers, long notes, and huge files", () => {
		expect(parseWeightImportCsv("date,weight\n,72\n", "KG").errors).toEqual([
			{ line: 2, reason: "Missing date" },
		]);
		expect(
			parseWeightImportCsv("date,weight\n2026-01-01,abc\n", "KG").errors,
		).toEqual([{ line: 2, reason: "Enter a valid weight" }]);
		expect(
			parseWeightImportCsv("date,weight\n2026-01-01,72\n", "KG").valid,
		).toHaveLength(1);
		expect(parseWeightImportCsv("foo,bar\n1,2\n", "KG").errors).toEqual([
			{ line: 1, reason: "Unsupported file header" },
		]);
		expect(
			parseWeightImportCsv(
				`date,weight,note\n2026-01-01,72,${"a".repeat(501)}\n`,
				"KG",
			).errors,
		).toEqual([{ line: 2, reason: "Note is too long" }]);

		const header = "date,weight\n";
		const manyRows = Array.from(
			{ length: MAX_IMPORT_ROWS + 1 },
			(_, index) => `2025-01-${String((index % 28) + 1).padStart(2, "0")},72`,
		).join("\n");
		expect(parseWeightImportCsv(`${header}${manyRows}`, "KG").errors).toEqual([
			{ line: 1, reason: "Too many rows" },
		]);
	});
});

describe("German headers", () => {
	it("accepts Datum, Gewicht and Notiz", () => {
		expect(
			parseWeightImportCsv(
				"Datum;Gewicht;Notiz\n02.01.2026;72,4;Morgens\n",
				"KG",
			),
		).toEqual({
			valid: [{ date: "2026-01-02", weightKg: 72.4, note: "Morgens" }],
			errors: [],
		});
	});

	it("accepts a unit in the German weight column", () => {
		const text = "Datum;Gewicht (lb)\n2026-01-02;190\n";
		expect(detectImportUnit(text)).toBe("LB");
		expect(parseWeightImportCsv(text, "LB").valid).toEqual([
			{ date: "2026-01-02", weightKg: 86.18 },
		]);
	});
});

describe("detectImportUnit", () => {
	it("reads the unit from the weight column", () => {
		expect(detectImportUnit("date,weight (kg),note\n")).toBe("KG");
		expect(detectImportUnit("\uFEFFDate; Weight (LB) \r\n")).toBe("LB");
	});

	it("returns null without a unit or with an unsupported header", () => {
		expect(detectImportUnit("")).toBeNull();
		expect(detectImportUnit("date,weight\n2026-01-02,72\n")).toBeNull();
		expect(detectImportUnit("foo,weight (lb)\n")).toBeNull();
		expect(detectImportUnit("date,weight (st)\n")).toBeNull();
	});

	it("keeps the given unit when the header names another one", () => {
		expect(
			parseWeightImportCsv("date,weight (lb)\n2026-01-02,90\n", "KG").valid,
		).toEqual([{ date: "2026-01-02", weightKg: 90 }]);
	});

	it.each(["KG", "LB"] as const)("round-trips the app's %s export", (unit) => {
		const entries = [
			{ date: "2026-01-02", weightKg: 86.18, note: '=1+1, "quoted"' },
			{ date: "2026-01-03", weightKg: 72.4, note: "'s morgens" },
		];
		const text = `\uFEFF${buildCsv(buildWeightCsvRows(entries, unit))}`;

		expect(detectImportUnit(text)).toBe(unit);
		expect(parseWeightImportCsv(text, unit)).toEqual({
			valid: entries,
			errors: [],
		});
	});
});

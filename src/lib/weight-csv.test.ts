import { describe, expect, it } from "vitest";
import { buildWeightCsvRows } from "./weight-csv";

describe("buildWeightCsvRows", () => {
	const entries = [
		{ date: "2026-01-02", weightKg: 72.4, note: "Morning" },
		{ date: "2026-01-01", weightKg: 73, note: null },
	];

	it("keeps stable English headers for re-import", () => {
		const [header] = buildWeightCsvRows(entries, "KG");

		expect(header).toEqual(["date", "weight (kg)", "note"]);
	});

	it("converts stored kilograms into the display unit", () => {
		const [, first] = buildWeightCsvRows(entries, "LB");

		expect(first).toEqual(["2026-01-02", "159.6", "Morning"]);
	});

	it("writes an empty cell when there is no note", () => {
		const [, , second] = buildWeightCsvRows(entries, "KG");

		expect(second).toEqual(["2026-01-01", "73", ""]);
	});
});

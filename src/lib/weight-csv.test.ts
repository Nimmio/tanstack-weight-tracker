import { describe, expect, it } from "vitest";
import { parseWeightImportCsv } from "#/features/weights/import";
import { buildCsv } from "./csv";
import { buildWeightCsvRows, formatCsvWeight } from "./weight-csv";

describe("buildWeightCsvRows", () => {
	const entries = [
		{ date: "2026-01-02", weightKg: 72.4, note: "Morning" },
		{ date: "2026-01-01", weightKg: 73, note: null },
	];

	it("keeps stable English headers for re-import", () => {
		const [header] = buildWeightCsvRows(entries, "KG");

		expect(header).toEqual(["date", "weight (kg)", "note"]);
	});

	it("converts stored kilograms into the display unit with two decimals", () => {
		const [, first] = buildWeightCsvRows(entries, "LB");

		expect(first).toEqual(["2026-01-02", "159.61", "Morning"]);
	});

	it("writes an empty cell when there is no note", () => {
		const [, , second] = buildWeightCsvRows(entries, "KG");

		expect(second).toEqual(["2026-01-01", "73", ""]);
	});

	it("keeps two decimals of kilogram precision", () => {
		expect(formatCsvWeight(72.45, "KG")).toBe("72.45");
		expect(formatCsvWeight(72.4, "KG")).toBe("72.4");
	});
});

describe("weight CSV round-trip", () => {
	const entries = [
		{ date: "2025-01-01", weightKg: 72.45, note: "Morning" },
		{ date: "2025-01-02", weightKg: 80.01, note: "=SUM(A1)" },
		{ date: "2025-01-03", weightKg: 64.37, note: "'quoted" },
		{ date: "2025-01-04", weightKg: 123.45, note: null },
	];

	it.each(["KG", "LB"] as const)(
		"recovers every stored value in %s",
		(unit) => {
			const csv = buildCsv(buildWeightCsvRows(entries, unit));
			const parsed = parseWeightImportCsv(csv, unit);

			expect(parsed.errors).toEqual([]);
			expect(parsed.valid).toEqual(
				entries.map((entry) => ({
					date: entry.date,
					weightKg: entry.weightKg,
					...(entry.note ? { note: entry.note } : {}),
				})),
			);
		},
	);
});

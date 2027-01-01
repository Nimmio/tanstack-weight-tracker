import type { WeightUnit } from "#/features/settings/schemas";
import { kgToLb, unitSymbol } from "#/lib/units";
import { downloadCsv } from "./csv";

/** Decimal places written to CSV so a re-import can recover the stored value. */
const CSV_WEIGHT_DECIMALS = 2;

/**
 * Rounds a number to a fixed number of decimal places.
 *
 * @param value - The number to round.
 * @param decimals - Number of decimal places.
 * @returns The rounded number.
 */
function roundTo(value: number, decimals: number): number {
	const factor = 10 ** decimals;
	return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Formats a stored kilogram value for CSV export with enough precision to
 * survive a round-trip through the database scale (`Decimal(5,2)`). Two
 * decimals in pounds are within half a hundredth of a kilogram, so rounding
 * the re-imported kilograms to two decimals recovers the original value.
 *
 * @param kg - Weight in kilograms.
 * @param unit - Unit of the exported weight column.
 * @returns The unlocalized decimal string.
 */
export function formatCsvWeight(kg: number, unit: WeightUnit): string {
	const value = unit === "KG" ? kg : kgToLb(kg);
	return String(roundTo(value, CSV_WEIGHT_DECIMALS));
}

/** Minimal weight entry shape needed for a CSV row. */
export type WeightCsvEntry = {
	date: string;
	weightKg: number;
	note: string | null;
};

/**
 * Builds the rows for a weight CSV export.
 *
 * The header stays deliberately stable and English (`date`, `weight (kg|lb)`,
 * `note`) because `parseWeightImportCsv` matches these exact column names
 * independent of the active UI language. Do not localize the headers or
 * exported files can no longer be re-imported.
 *
 * @param entries - Weight entries in display order.
 * @param unit - Unit to convert stored kilograms into.
 * @returns Header row followed by one row per entry.
 */
export function buildWeightCsvRows(
	entries: WeightCsvEntry[],
	unit: WeightUnit,
): string[][] {
	const header = ["date", `weight (${unitSymbol(unit)})`, "note"];
	const rows = entries.map((entry) => [
		entry.date,
		formatCsvWeight(entry.weightKg, unit),
		entry.note ?? "",
	]);
	return [header, ...rows];
}

/**
 * Downloads weight entries as a CSV file.
 *
 * @param filename - Suggested download name.
 * @param entries - Weight entries in display order.
 * @param unit - Unit to convert stored kilograms into.
 */
export function downloadWeightCsv(
	filename: string,
	entries: WeightCsvEntry[],
	unit: WeightUnit,
): void {
	downloadCsv(filename, buildWeightCsvRows(entries, unit));
}

import type { WeightUnit } from "#/features/settings/schemas";
import { toDisplay, unitSymbol } from "#/lib/units";
import { downloadCsv } from "./csv";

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
		String(toDisplay(entry.weightKg, unit)),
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

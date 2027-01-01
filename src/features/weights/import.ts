import type { WeightUnit } from "#/features/settings/schemas";
import { parseCsv } from "#/lib/csv";
import { isValidIsoDate } from "#/lib/dates";
import { fromDisplay } from "#/lib/units";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import {
	type CreateWeightInput,
	createWeightSchema,
	MAX_IMPORT_ROWS,
} from "./schemas";

/** A row that failed import validation. */
export type ImportRowError = {
	line: number;
	reason: string;
};

/** Validated import rows plus per-line errors. */
export type WeightImportResult = {
	valid: CreateWeightInput[];
	errors: ImportRowError[];
};

type DateParseResult =
	| { ok: true; date: string }
	| { ok: false; reason: string };

/**
 * Converts a validated calendar date into ISO format, rejecting impossible
 * dates and ambiguous slash dates.
 *
 * @param raw - Date text from the CSV.
 * @returns The ISO date or a validation reason.
 */
export function parseImportDate(raw: string): DateParseResult {
	const value = raw.trim();
	if (!value) return { ok: false, reason: "Missing date" };

	const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (iso) {
		return isValidIsoDate(value)
			? { ok: true, date: value }
			: { ok: false, reason: "Enter a valid date" };
	}

	const dotted = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value);
	if (dotted) {
		const date = toIsoDate(dotted[3], dotted[2], dotted[1]);
		return date
			? { ok: true, date }
			: { ok: false, reason: "Enter a valid date" };
	}

	const slashed = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
	if (slashed) {
		const first = Number(slashed[1]);
		const second = Number(slashed[2]);
		let day: string;
		let month: string;
		if (first > 12 && second <= 12) {
			day = slashed[1];
			month = slashed[2];
		} else if (second > 12 && first <= 12) {
			month = slashed[1];
			day = slashed[2];
		} else if (first === second && first <= 12) {
			day = slashed[1];
			month = slashed[2];
		} else {
			return { ok: false, reason: "Ambiguous date format" };
		}
		const date = toIsoDate(slashed[3], month, day);
		return date
			? { ok: true, date }
			: { ok: false, reason: "Enter a valid date" };
	}

	return { ok: false, reason: "Enter a valid date" };
}

/**
 * Pads and validates a candidate calendar date.
 *
 * @param year - Four-digit year text.
 * @param month - One- or two-digit month text.
 * @param day - One- or two-digit day text.
 * @returns ISO date string, or null when invalid.
 */
function toIsoDate(year: string, month: string, day: string): string | null {
	const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
	return isValidIsoDate(iso) ? iso : null;
}

/**
 * Parses a weight cell in the selected display unit and converts it to kg.
 *
 * @param raw - Weight text from the CSV.
 * @param unit - Unit chosen by the user.
 * @returns Kilograms, or a validation reason.
 */
function parseImportWeight(
	raw: string,
	unit: WeightUnit,
): { ok: true; weightKg: number } | { ok: false; reason: string } {
	const value = raw.trim();
	if (!value) return { ok: false, reason: "Missing weight" };

	let normalized = value;
	if (value.includes(",")) {
		if (value.includes(".") || value.split(",").length > 2) {
			return { ok: false, reason: "Enter a valid weight" };
		}
		normalized = value.replace(",", ".");
	}
	if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) {
		return { ok: false, reason: "Enter a valid weight" };
	}
	const numeric = Number(normalized);
	if (!Number.isFinite(numeric) || numeric < 0) {
		return { ok: false, reason: "Enter a valid weight" };
	}
	try {
		// createWeightSchema rounds the converted kilograms to database precision.
		return { ok: true, weightKg: fromDisplay(numeric, unit) };
	} catch {
		return { ok: false, reason: "Enter a valid weight" };
	}
}

/** Column positions and weight unit read from a CSV header row. */
type ImportHeader = {
	dateIndex: number;
	weightIndex: number;
	/** -1 when the file has no note column. */
	noteIndex: number;
	/** Unit named in the weight column, or null when it names none. */
	unit: WeightUnit | null;
};

const WEIGHT_HEADER = /^(?:weight|gewicht)(?:\s*\((kg|lb)\))?$/;

/**
 * Finds the import columns in a header row. Accepts the English export names
 * and their German equivalents, ignoring case and surrounding spaces.
 *
 * @param cells - Cells of the first CSV row.
 * @returns The column positions and unit, or null when date or weight is missing.
 */
function readImportHeader(cells: string[]): ImportHeader | null {
	const header = cells.map((cell) => cell.trim().toLowerCase());
	const dateIndex = header.findIndex((cell) => /^(?:date|datum)$/.test(cell));
	const weightIndex = header.findIndex((cell) => WEIGHT_HEADER.test(cell));
	const noteIndex = header.findIndex((cell) => /^(?:note|notiz)$/.test(cell));
	if (dateIndex === -1 || weightIndex === -1) return null;

	const symbol = WEIGHT_HEADER.exec(header[weightIndex])?.[1];
	const unit = symbol === "kg" ? "KG" : symbol === "lb" ? "LB" : null;
	return { dateIndex, weightIndex, noteIndex, unit };
}

/**
 * Reads the weight unit from the header of a CSV file, such as `weight (lb)`.
 *
 * @param text - Raw CSV text.
 * @returns The unit, or null when the header is unsupported or names none.
 */
export function detectImportUnit(text: string): WeightUnit | null {
	const rows = parseCsv(text);
	return rows.length === 0 ? null : (readImportHeader(rows[0])?.unit ?? null);
}

/**
 * Validates CSV text for weight import. Accepts the export headers (`date`,
 * `weight`, `note`, including `weight (kg)`/`weight (lb)`) and the German names
 * `datum`, `gewicht`, `notiz`. Always applies the given unit, even when the
 * header names another one; callers can read that with {@link detectImportUnit}.
 * Reports per-line errors while keeping valid rows. Duplicate dates inside the
 * file are rejected after the first occurrence.
 *
 * @param text - Raw CSV text.
 * @param unit - Unit of the weight column chosen by the user.
 * @returns Validated rows and errors with line numbers.
 */
export function parseWeightImportCsv(
	text: string,
	unit: WeightUnit,
): WeightImportResult {
	const rows = parseCsv(text);
	if (rows.length === 0) {
		return {
			valid: [],
			errors: [{ line: 1, reason: "Unsupported file header" }],
		};
	}
	if (rows.length - 1 > MAX_IMPORT_ROWS) {
		return { valid: [], errors: [{ line: 1, reason: "Too many rows" }] };
	}

	const header = readImportHeader(rows[0]);
	if (!header) {
		return {
			valid: [],
			errors: [{ line: 1, reason: "Unsupported file header" }],
		};
	}

	const { dateIndex, weightIndex, noteIndex } = header;
	const valid: CreateWeightInput[] = [];
	const errors: ImportRowError[] = [];
	const seenDates = new Set<string>();

	for (const [rowIndex, row] of rows.slice(1).entries()) {
		const line = rowIndex + 2;
		if (row.every((cell) => cell.trim() === "")) continue;

		const dateResult = parseImportDate(row[dateIndex] ?? "");
		if (!dateResult.ok) {
			errors.push({ line, reason: dateResult.reason });
			continue;
		}
		if (seenDates.has(dateResult.date)) {
			errors.push({ line, reason: "Duplicate date in file" });
			continue;
		}

		const weightResult = parseImportWeight(row[weightIndex] ?? "", unit);
		if (!weightResult.ok) {
			errors.push({ line, reason: weightResult.reason });
			continue;
		}

		const note = noteIndex === -1 ? "" : (row[noteIndex] ?? "").trim();
		if (note.length > 500) {
			errors.push({ line, reason: "Note is too long" });
			continue;
		}

		const parsed = createWeightSchema.safeParse({
			date: dateResult.date,
			weightKg: weightResult.weightKg,
			...(note ? { note } : {}),
		});
		if (!parsed.success) {
			errors.push({
				line,
				reason: localizeValidationMessage(
					parsed.error.issues[0]?.message ?? m.check_values(),
					unit,
				),
			});
			continue;
		}

		seenDates.add(dateResult.date);
		valid.push(parsed.data);
	}

	return { valid, errors };
}

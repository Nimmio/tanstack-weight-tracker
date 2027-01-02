import { z } from "zod";
import type { WeightUnit } from "#/features/settings/schemas";
import { toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";

/** Shared identifier validation: non-empty and bounded to 64 characters. */
export const idSchema = z.string().min(1).max(64);

/** Parameters attached to a locale-agnostic validation error code. */
export type ValidationErrorParams = Record<string, string | number>;

type ParsedValidationError = {
	key: string;
	params: ValidationErrorParams;
};

/**
 * Serializes a stable validation error code and its parameters. Schemas stay
 * locale- and unit-agnostic; the UI maps the code to a Paraglide message.
 *
 * @param key - Stable error code, matching a message mapping.
 * @param params - Optional parameters such as numeric bounds in kilograms.
 * @returns The encoded validation error.
 */
export function validationError(
	key: string,
	params?: ValidationErrorParams,
): string {
	return JSON.stringify(params ? { key, params } : { key });
}

/**
 * Parses an encoded validation error without trusting arbitrary JSON shapes.
 *
 * @param message - A message produced by a validation schema.
 * @returns The parsed code and params, or null for plain messages.
 */
function parseValidationError(message: string): ParsedValidationError | null {
	if (!message.startsWith("{")) return null;
	try {
		const parsed: unknown = JSON.parse(message);
		if (typeof parsed !== "object" || parsed === null) return null;
		const record = parsed as { key?: unknown; params?: unknown };
		if (typeof record.key !== "string") return null;
		const params: ValidationErrorParams = {};
		if (typeof record.params === "object" && record.params !== null) {
			for (const [key, value] of Object.entries(record.params)) {
				if (typeof value === "string" || typeof value === "number") {
					params[key] = value;
				}
			}
		}
		return { key: record.key, params };
	} catch {
		return null;
	}
}

/**
 * Formats a stored kilogram bound in the user's display unit, without trailing
 * forced decimals so "20 kg" or "44.1 lb" stay compact.
 *
 * @param kg - Bound in kilograms.
 * @param unit - User's display unit.
 * @returns The formatted bound value.
 */
function formatWeightBound(kg: number, unit: WeightUnit): string {
	return new Intl.NumberFormat(getLocale(), {
		maximumFractionDigits: 1,
	}).format(toDisplay(kg, unit));
}

/**
 * Converts a kilogram bound into the message parameters for the display unit.
 *
 * @param kg - Bound in kilograms.
 * @param unit - User's display unit.
 * @returns The formatted value and unit symbol, or null for invalid input.
 */
function weightBoundParams(kg: unknown, unit: WeightUnit) {
	const value = typeof kg === "number" ? kg : Number(kg);
	if (!Number.isFinite(value)) return null;
	return { value: formatWeightBound(value, unit), unit: unitSymbol(unit) };
}

/**
 * Maps a parsed validation error code to the active app language.
 *
 * @param code - Parsed error code and params.
 * @param unit - User's display unit.
 * @returns The localized message, or null when the code is unknown.
 */
function localizeValidationError(
	code: ParsedValidationError,
	unit: WeightUnit,
): string | null {
	switch (code.key) {
		case "date_invalid":
			return m.date_invalid();
		case "date_future":
			return m.date_future();
		case "weight_enter":
			return m.weight_enter();
		case "weight_min": {
			const bound = weightBoundParams(code.params.min, unit);
			return bound
				? m.weight_min({ min: bound.value, unit: bound.unit })
				: null;
		}
		case "weight_max": {
			const bound = weightBoundParams(code.params.max, unit);
			return bound
				? m.weight_max({ max: bound.value, unit: bound.unit })
				: null;
		}
		case "band_min": {
			const bound = weightBoundParams(code.params.min ?? 0.1, unit);
			return bound ? m.band_min({ min: bound.value, unit: bound.unit }) : null;
		}
		case "band_max": {
			const bound = weightBoundParams(code.params.max ?? 20, unit);
			return bound ? m.band_max({ max: bound.value, unit: bound.unit }) : null;
		}
		case "import_error_no_valid_rows":
			return m.import_error_no_valid_rows();
		case "import_error_too_many_rows":
			return m.import_error_too_many_rows();
		case "import_error_duplicate_date":
			return m.import_error_duplicate_date();
		default:
			return null;
	}
}

/**
 * Translates a known validation or server message into the active app language.
 * Schemas stay locale-agnostic so the same messages work on the server.
 *
 * @param message - A message produced by a validation schema.
 * @param unit - User's display unit for weight bounds, defaulting to kilograms.
 * @returns The localized message, or null when it is unknown.
 */
export function localizeKnownMessage(
	message: string,
	unit: WeightUnit = "KG",
): string | null {
	const parsed = parseValidationError(message);
	if (parsed) {
		const localized = localizeValidationError(parsed, unit);
		if (localized !== null) return localized;
	}

	switch (message) {
		case "Email is required":
			return m.email_required();
		case "Enter a valid email":
			return m.email_invalid();
		case "Password is required":
			return m.password_required();
		case "Use at least 8 characters":
		case "Use at least 6 characters":
		case "Use at least 12 characters":
			return m.password_min();
		case "Confirm your password":
			return m.confirm_password_required();
		case "Passwords do not match":
			return m.passwords_do_not_match();
		case "The password you entered has been compromised. Please choose a different password.":
			return m.password_compromised();
		case "Name is required":
			return m.name_required();
		case "Name is too long":
			return m.name_too_long();
		case "Photo must be 10 MB or smaller":
			return m.photo_too_large();
		case "Enter a valid date":
			return m.date_invalid();
		case "Date cannot be in the future":
			return m.date_future();
		case "Enter a weight":
			return m.weight_enter();
		case "Enter a valid weight":
			return m.valid_weight();
		case "Missing date":
			return m.import_error_missing_date();
		case "Ambiguous date format":
			return m.import_error_ambiguous_date();
		case "Missing weight":
			return m.import_error_missing_weight();
		case "Note is too long":
			return m.import_error_note_too_long();
		case "Duplicate date in file":
			return m.import_error_duplicate_date();
		case "Unsupported file header":
			return m.import_error_header();
		case "Too many rows":
			return m.import_error_too_many_rows();
		case "No valid rows to import":
			return m.import_error_no_valid_rows();
		case "Current password is required":
			return m.current_password_required();
		case "Invalid password":
			return m.invalid_password();
		case "Email is the same":
			return m.email_same();
		case "Email already in use":
			return m.email_already_in_use();
		case "Email is not configured":
			return m.change_email_not_configured();
		case "Unable to send confirmation email":
			return m.change_email_error();
		case "Enter a length between 20 and 300 cm":
			return m.measurement_value_length();
		case "Enter a body fat percentage between 1 and 75":
			return m.measurement_value_body_fat();
		case "Entry limit reached":
			return m.error_entry_limit();
		case "An entry for this date already exists":
			return m.error_entry_exists();
		case "Storage limit reached":
			return m.error_storage_limit();
		case "Too many uploads in progress. Finish or cancel the others first.":
			return m.error_too_many_uploads();
		case "Unauthorized":
			return m.error_signed_out();
		case "Unsupported image type":
			return m.photo_invalid_type();
		default:
			break;
	}

	const minimum = message.match(/^Weight must be at least (\d+) kg$/);
	if (minimum) {
		return m.weight_min({
			min: formatWeightBound(Number(minimum[1]), unit),
			unit: unitSymbol(unit),
		});
	}

	const maximum = message.match(/^Weight must be at most (\d+) kg$/);
	if (maximum) {
		return m.weight_max({
			max: formatWeightBound(Number(maximum[1]), unit),
			unit: unitSymbol(unit),
		});
	}

	const heightMinimum = message.match(/^Height must be at least (\d+) cm$/);
	if (heightMinimum) {
		return m.height_min({ min: heightMinimum[1] });
	}

	const heightMaximum = message.match(/^Height must be at most (\d+) cm$/);
	if (heightMaximum) {
		return m.height_max({ max: heightMaximum[1] });
	}

	if (message === "Band must be at least 0.1 kg") {
		return m.band_min({
			min: formatWeightBound(0.1, unit),
			unit: unitSymbol(unit),
		});
	}
	if (message === "Band must be at most 20 kg") {
		return m.band_max({
			max: formatWeightBound(20, unit),
			unit: unitSymbol(unit),
		});
	}

	return null;
}

/**
 * Translates a validation message for display next to a form field.
 *
 * @param message - A message produced by a validation schema.
 * @param unit - User's display unit for weight bounds, defaulting to kilograms.
 * @returns The localized message, or the original when it is unknown.
 */
export function localizeValidationMessage(
	message: string,
	unit?: WeightUnit,
): string {
	return localizeKnownMessage(message, unit) ?? message;
}

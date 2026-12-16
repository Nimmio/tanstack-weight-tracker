import type { WeightUnit } from "#/features/settings/schemas";
import { formatNumber } from "#/lib/format";

/** Number of pounds in one kilogram. */
export const KG_TO_LB = 2.2046226218487757;
/** Number of centimeters in one inch. */
export const CM_PER_INCH = 2.54;

/**
 * Converts centimeters to inches.
 *
 * @param cm - Length in centimeters.
 * @returns Length in inches.
 */
export function cmToIn(cm: number): number {
	return cm / CM_PER_INCH;
}

/**
 * Converts inches to centimeters.
 *
 * @param inches - Length in inches.
 * @returns Length in centimeters.
 */
export function inToCm(inches: number): number {
	return inches * CM_PER_INCH;
}

/**
 * Converts a stored length in centimeters to the display unit.
 *
 * @param cm - Length in centimeters.
 * @param unit - The user's unit preference (KG = metric, LB = imperial).
 * @returns Rounded display value in cm or inches.
 */
export function lengthToDisplay(cm: number, unit: WeightUnit): number {
	return roundTo(unit === "KG" ? cm : cmToIn(cm), 1);
}

/**
 * Converts a length typed in the display unit into centimeters.
 *
 * @param value - Value in cm or inches.
 * @param unit - The user's unit preference.
 * @returns Length in centimeters.
 */
export function lengthFromDisplay(value: number, unit: WeightUnit): number {
	if (!Number.isFinite(value)) {
		throw new RangeError("Length must be a finite number");
	}
	return unit === "KG" ? value : inToCm(value);
}

/**
 * Returns the short length symbol for a display unit.
 *
 * @param unit - The user's unit preference.
 * @returns "cm" or "in".
 */
export function lengthUnitSymbol(unit: WeightUnit): string {
	return unit === "KG" ? "cm" : "in";
}

/**
 * Converts a weight in kilograms to pounds.
 *
 * @param kg - Weight in kilograms. Must be finite and non-negative.
 * @returns The weight in pounds.
 */
export function kgToLb(kg: number): number {
	assertNonNegative(kg, "kg");
	return kg * KG_TO_LB;
}

/**
 * Converts a weight in pounds to kilograms.
 *
 * @param lb - Weight in pounds. Must be finite and non-negative.
 * @returns The weight in kilograms.
 */
export function lbToKg(lb: number): number {
	assertNonNegative(lb, "lb");
	return lb / KG_TO_LB;
}

/**
 * Converts a stored kilogram value into the number shown to the user, rounded
 * to one decimal place.
 *
 * @param kg - Weight in kilograms.
 * @param unit - The user's display unit.
 * @returns The display value in the requested unit.
 */
export function toDisplay(kg: number, unit: WeightUnit): number {
	const value = unit === "KG" ? kg : kgToLb(kg);
	return roundTo(value, 1);
}

/**
 * Converts a value typed in the user's display unit into kilograms. The result
 * is not rounded; the database scale decides how the value is stored.
 *
 * @param value - Value typed by the user.
 * @param unit - The unit of the typed value.
 * @returns The weight in kilograms.
 */
export function fromDisplay(value: number, unit: WeightUnit): number {
	if (!Number.isFinite(value)) {
		throw new RangeError("Weight must be a finite number");
	}
	return unit === "KG" ? value : lbToKg(value);
}

/**
 * Formats a stored kilogram value for display, for example "72.4 kg".
 *
 * @param kg - Weight in kilograms.
 * @param unit - The user's display unit.
 * @returns A localized one-decimal string with the unit symbol.
 */
export function formatWeight(kg: number, unit: WeightUnit): string {
	const value = toDisplay(kg, unit);
	return `${formatNumber(value)} ${unit === "KG" ? "kg" : "lb"}`;
}

/**
 * Returns the short symbol for a weight unit.
 *
 * @param unit - The unit to label.
 * @returns "kg" or "lb".
 */
export function unitSymbol(unit: WeightUnit): string {
	return unit === "KG" ? "kg" : "lb";
}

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
 * Rejects negative or non-finite values while allowing zero.
 *
 * @param value - Number to check.
 * @param label - Name used in the error message.
 */
function assertNonNegative(value: number, label: string): void {
	if (!Number.isFinite(value)) {
		throw new RangeError(`${label} must be a finite number`);
	}
	if (value < 0) {
		throw new RangeError(`${label} cannot be negative`);
	}
}

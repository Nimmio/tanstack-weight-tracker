/** WHO BMI categories. */
export type BmiCategory = "underweight" | "normal" | "overweight" | "obese";

/** BMI estimate rounded to one decimal with its category. */
export type BmiResult = {
	value: number;
	category: BmiCategory;
};

/**
 * Estimates body mass index from weight in kilograms and height in centimeters.
 * BMI is only a screening estimate and does not account for body composition.
 *
 * @param weightKg - Weight in kilograms.
 * @param heightCm - Height in centimeters.
 * @returns One-decimal BMI and category, or null for invalid inputs.
 */
export function bmi(weightKg: number, heightCm: number): BmiResult | null {
	if (
		!Number.isFinite(weightKg) ||
		!Number.isFinite(heightCm) ||
		heightCm <= 0 ||
		weightKg <= 0
	) {
		return null;
	}

	const meters = heightCm / 100;
	const raw = weightKg / (meters * meters);
	const value = Math.round(raw * 10) / 10;
	const category: BmiCategory =
		raw < 18.5
			? "underweight"
			: raw < 25
				? "normal"
				: raw < 30
					? "overweight"
					: "obese";

	return { value, category };
}

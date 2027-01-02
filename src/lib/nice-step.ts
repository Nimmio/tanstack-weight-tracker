/**
 * Finds the smallest round axis step (1, 2 or 5 times a power of ten) that
 * splits a span into at most the given number of intervals.
 *
 * @param span - The length of the axis range.
 * @param maxIntervals - The highest number of intervals that fits.
 * @returns The step, or 1 for an empty span.
 */
export function niceStep(span: number, maxIntervals: number): number {
	if (!(span > 0) || !(maxIntervals > 0)) return 1;
	const raw = span / maxIntervals;
	const power = 10 ** Math.floor(Math.log10(raw));
	const factor = [1, 2, 5].find((item) => item * power >= raw * (1 - 1e-9));
	return (factor ?? 10) * power;
}

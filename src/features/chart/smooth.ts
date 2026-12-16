const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_WINDOW_DAYS = 7;
const MIN_WINDOW_POINTS = 3;

/** A dated point used by the moving-average helper; null marks a photo-only day. */
export type SmoothPoint = {
	date: string;
	weightKg: number | null;
};

/**
 * Converts a plain `YYYY-MM-DD` date into a whole UTC day number.
 *
 * @param iso - Plain calendar date.
 * @returns Days since the Unix epoch.
 */
function epochDay(iso: string): number {
	return Date.parse(`${iso}T00:00:00.000Z`) / DAY_MS;
}

/**
 * Computes a trailing moving average in kilograms for each sorted point. The
 * window covers the point's date and the preceding `windowDays - 1` calendar
 * days; photo-only days receive the average for their date but do not count as
 * entries. Runs in O(n) with a sliding window.
 *
 * @param points - Dated weights, in any order.
 * @param windowDays - Length of the trailing calendar window, default 7.
 * @returns One average per point in ascending date order, or null with fewer
 * than three entries in the window.
 */
export function movingAverage(
	points: SmoothPoint[],
	windowDays = DEFAULT_WINDOW_DAYS,
): Array<number | null> {
	const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
	const span =
		Number.isFinite(windowDays) && windowDays > 0
			? Math.max(1, Math.floor(windowDays)) - 1
			: DEFAULT_WINDOW_DAYS - 1;

	let left = 0;
	let sum = 0;
	let count = 0;

	return sorted.map((point, index) => {
		if (point.weightKg !== null) {
			sum += point.weightKg;
			count += 1;
		}

		const cutoff = epochDay(point.date) - span;
		while (left <= index && epochDay(sorted[left].date) < cutoff) {
			const leftWeight = sorted[left].weightKg;
			if (leftWeight !== null) {
				sum -= leftWeight;
				count -= 1;
			}
			left += 1;
		}

		return count >= MIN_WINDOW_POINTS ? sum / count : null;
	});
}

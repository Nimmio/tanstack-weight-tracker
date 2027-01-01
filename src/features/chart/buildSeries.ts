import { movingAverage } from "./smooth";

export type WeightLike = {
	date: string;
	weightKg: number;
	note?: string | null;
};

/** Number of photos taken on one plain date. */
export type PhotoDayLike = {
	date: string;
	count: number;
};

export type ChartPoint = {
	date: string;
	weightKg: number | null;
	/** False on photo-only days, whose weight may be filled in for display. */
	hasWeight: boolean;
	avgKg: number | null;
	note: string | null;
	photoCount: number;
};

/**
 * Merges weights and photo days into one ascending series by date. Photo-only days
 * keep a null weight so the chart can place them at the nearest recorded weight.
 *
 * @param weights - Weight entries with plain dates.
 * @param photoDays - Photo counts per plain date.
 * @returns One point per date that has a weight or photo.
 */
export function buildSeries(
	weights: WeightLike[],
	photoDays: PhotoDayLike[],
): ChartPoint[] {
	const byDate = new Map<string, Omit<ChartPoint, "avgKg">>();

	for (const weight of weights) {
		const existing = byDate.get(weight.date);
		if (existing) {
			existing.weightKg = weight.weightKg;
			existing.hasWeight = true;
			existing.note = weight.note ?? null;
		} else {
			byDate.set(weight.date, {
				date: weight.date,
				weightKg: weight.weightKg,
				hasWeight: true,
				note: weight.note ?? null,
				photoCount: 0,
			});
		}
	}

	for (const day of photoDays) {
		const existing = byDate.get(day.date);
		if (existing) {
			existing.photoCount += day.count;
		} else {
			byDate.set(day.date, {
				date: day.date,
				weightKg: null,
				hasWeight: false,
				note: null,
				photoCount: day.count,
			});
		}
	}

	const points = [...byDate.values()].sort((a, b) =>
		a.date.localeCompare(b.date),
	);
	const averages = movingAverage(points);
	return points.map((point, index) => ({
		...point,
		avgKg: averages[index] ?? null,
	}));
}

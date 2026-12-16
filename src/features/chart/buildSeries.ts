import { movingAverage } from "./smooth";

export type WeightLike = {
	date: string;
	weightKg: number;
	note?: string | null;
};

export type PhotoLike = {
	id: string;
	takenOn: string;
	url?: string;
};

export type ChartPoint = {
	date: string;
	weightKg: number | null;
	avgKg: number | null;
	note: string | null;
	photos: PhotoLike[];
};

/**
 * Merges weights and photos into one ascending series by date. Photo-only days
 * keep a null weight so the chart can place them at the nearest recorded weight.
 *
 * @param weights - Weight entries with plain dates.
 * @param photos - Photos with plain `takenOn` dates.
 * @returns One point per date that has a weight or photo.
 */
export function buildSeries(
	weights: WeightLike[],
	photos: PhotoLike[],
): ChartPoint[] {
	const byDate = new Map<string, Omit<ChartPoint, "avgKg">>();

	for (const weight of weights) {
		const existing = byDate.get(weight.date);
		if (existing) {
			existing.weightKg = weight.weightKg;
			existing.note = weight.note ?? null;
		} else {
			byDate.set(weight.date, {
				date: weight.date,
				weightKg: weight.weightKg,
				note: weight.note ?? null,
				photos: [],
			});
		}
	}

	for (const photo of photos) {
		const existing = byDate.get(photo.takenOn);
		if (existing) {
			existing.photos.push(photo);
		} else {
			byDate.set(photo.takenOn, {
				date: photo.takenOn,
				weightKg: null,
				note: null,
				photos: [photo],
			});
		}
	}

	const points = [...byDate.values()]
		.map((point) => ({
			...point,
			photos: [...point.photos].sort((a, b) => a.id.localeCompare(b.id)),
		}))
		.sort((a, b) => a.date.localeCompare(b.date));
	const averages = movingAverage(points);
	return points.map((point, index) => ({
		...point,
		avgKg: averages[index] ?? null,
	}));
}

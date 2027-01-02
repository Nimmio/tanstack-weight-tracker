import { daysBetweenIso } from "#/lib/dates";
import type { ChartPoint } from "./buildSeries";

export type GapSplit = {
	/** Section number of every point, ascending. */
	segments: number[];
	/** Index pairs of the logged weights on both sides of each gap. */
	gaps: Array<[number, number]>;
};

/**
 * Splits a series where two logged weights are too far apart, so the chart does
 * not suggest measurements that never happened. Photo-only days that are not
 * covered by close logged weights form sections of their own.
 *
 * @param points - Ascending chart points.
 * @param maxDays - The longest distance that still counts as continuous.
 * @returns The section per point and the gaps between logged weights.
 */
export function splitAtGaps(points: ChartPoint[], maxDays = 7): GapSplit {
	const logged = points.flatMap((point, index) =>
		point.hasWeight ? [index] : [],
	);
	const apart = (from: number, to: number) =>
		daysBetweenIso(points[from].date, points[to].date) > maxDays;
	const gaps: Array<[number, number]> = [];
	for (let i = 1; i < logged.length; i++) {
		if (apart(logged[i - 1], logged[i])) {
			gaps.push([logged[i - 1], logged[i]]);
		}
	}

	const isDetached = (index: number) => {
		if (points[index].hasWeight || logged.length === 0) return false;
		const first = logged[0];
		const last = logged[logged.length - 1];
		if (index < first) return apart(index, first);
		if (index > last) return apart(last, index);
		return gaps.some(([from, to]) => index > from && index < to);
	};
	const gapEnds = new Set(gaps.map(([, to]) => to));

	let segment = 0;
	let previousDetached = false;
	const segments = points.map((_, index) => {
		const detached = isDetached(index);
		if (index > 0 && (detached || previousDetached || gapEnds.has(index))) {
			segment++;
		}
		previousDetached = detached;
		return segment;
	});

	return { segments, gaps };
}

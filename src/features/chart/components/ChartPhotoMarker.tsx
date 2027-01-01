import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";
import type { ChartPoint } from "../buildSeries";

type ChartPhotoMarkerProps = {
	point: ChartPoint;
	cx?: number;
	cy?: number;
	onActivate: (point: ChartPoint) => void;
};

/**
 * Focusable SVG marker that opens the photos for a chart day. Its focus ring
 * lives in `styles.css` so the stroke renders reliably on SVG shapes.
 *
 * @param props.point - The chart point that has photos.
 * @param props.cx - Marker center X from Recharts.
 * @param props.cy - Marker center Y from Recharts.
 * @param props.onActivate - Opens the photo day dialog.
 * @returns The interactive chart marker.
 */
export function ChartPhotoMarker({
	point,
	cx,
	cy,
	onActivate,
}: ChartPhotoMarkerProps) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: SVG chart markers cannot be button elements
		<circle
			cx={cx}
			cy={cy}
			r={7}
			fill="var(--chart-2)"
			stroke="var(--background)"
			strokeWidth={2}
			role="button"
			tabIndex={0}
			aria-label={m.photo_marker({ date: formatDate(point.date, "long") })}
			className="chart-photo-marker cursor-pointer"
			onClick={() => onActivate(point)}
			onKeyDown={(event) => {
				if (event.key === "Enter" || event.key === " ") {
					event.preventDefault();
					onActivate(point);
				}
			}}
		/>
	);
}

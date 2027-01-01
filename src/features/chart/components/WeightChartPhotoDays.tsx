import { Button } from "#/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";
import type { ChartPoint } from "../buildSeries";

const INLINE_PHOTO_DAY_LIMIT = 4;

type WeightChartPhotoDaysProps = {
	photoPoints: ChartPoint[];
	onOpen: (point: ChartPoint) => void;
};

/**
 * Inline or popover list of chart days that have photos, giving keyboard and
 * screen-reader users a non-SVG way to reach the same days as the markers.
 *
 * @param props.photoPoints - Chart points with at least one photo.
 * @param props.onOpen - Opens the photo day dialog.
 * @returns The photo days row.
 */
export function WeightChartPhotoDays({
	photoPoints,
	onOpen,
}: WeightChartPhotoDaysProps) {
	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			<span className="text-muted-foreground">{m.photo_days()}</span>
			{photoPoints.length <= INLINE_PHOTO_DAY_LIMIT ? (
				photoPoints.map((point) => (
					<Button
						key={point.date}
						type="button"
						variant="outline"
						size="sm"
						aria-label={m.open_photos_from({
							date: formatDate(point.date, "long"),
						})}
						onClick={() => onOpen(point)}
					>
						{formatDate(point.date, "medium")}
					</Button>
				))
			) : (
				<Popover>
					<PopoverTrigger asChild>
						<Button type="button" variant="outline" size="sm">
							{m.n_photo_days({ count: photoPoints.length })}
						</Button>
					</PopoverTrigger>
					<PopoverContent align="start" className="w-60 p-1">
						<div className="flex flex-col">
							{photoPoints.map((point) => (
								<Button
									key={point.date}
									type="button"
									variant="ghost"
									size="sm"
									className="justify-start"
									aria-label={m.open_photos_from({
										date: formatDate(point.date, "long"),
									})}
									onClick={() => onOpen(point)}
								>
									{formatDate(point.date, "medium")}
								</Button>
							))}
						</div>
					</PopoverContent>
				</Popover>
			)}
		</div>
	);
}

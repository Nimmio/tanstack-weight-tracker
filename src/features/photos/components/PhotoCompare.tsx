import { Columns2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { useWeightUnit } from "#/features/settings/queries";
import type { WeightUnit } from "#/features/settings/schemas";
import { useWeights } from "#/features/weights/queries";
import { useFocusReturn } from "#/hooks/use-focus-return";
import { parseIsoDate } from "#/lib/dates";
import { formatDate, formatNumber } from "#/lib/format";
import { formatWeight, toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { usePhotos } from "../queries";
import type { PhotoAngle } from "../schemas";
import { photoOptionLabel } from "./photo-labels";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Picks the default comparison pair. When at least two photos share a non-null
 * angle, those matching photos are chosen; otherwise the two newest photos are
 * used. The newer photo goes on the right and the older on the left.
 *
 * @param photos - Photos ordered newest first.
 * @returns Left and right photo IDs, or null with fewer than two photos.
 */
export function pickDefaultComparePair(
	photos: Array<{ id: string; angle?: PhotoAngle | null }>,
): { leftId: string; rightId: string } | null {
	if (photos.length < 2) return null;
	const groups = new Map<PhotoAngle, string[]>();
	for (const photo of photos) {
		if (!photo.angle) continue;
		const group = groups.get(photo.angle) ?? [];
		group.push(photo.id);
		groups.set(photo.angle, group);
		if (group.length === 2) {
			return { leftId: group[1], rightId: group[0] };
		}
	}
	return { leftId: photos[1].id, rightId: photos[0].id };
}

type PhotoMetaProps = {
	date: string;
	weightKg: number | undefined;
	unit: WeightUnit;
};

/**
 * Caption under a compared photo with the date and the matching weight.
 *
 * @param props.date - The photo's plain date.
 * @param props.weightKg - The weight entry on that date, if one exists.
 * @param props.unit - The display unit.
 * @returns The photo metadata lines.
 */
function PhotoMeta({ date, weightKg, unit }: PhotoMetaProps) {
	return (
		<div className="space-y-1 text-center text-sm">
			<p className="font-medium">{formatDate(date, "medium")}</p>
			{weightKg === undefined ? (
				<p className="text-muted-foreground" title={m.compare_no_weight_hint()}>
					<span aria-hidden="true">—</span>
					<span className="sr-only">{m.compare_no_weight_hint()}</span>
				</p>
			) : (
				<p className="text-muted-foreground">{formatWeight(weightKg, unit)}</p>
			)}
		</div>
	);
}

type CompareDeltaProps = {
	deltaKg: number | null;
	dayCount: number | null;
	unit: WeightUnit;
};

/**
 * Difference in weight and days between the two selected photos.
 *
 * @param props.deltaKg - Right weight minus left weight in kilograms, or null.
 * @param props.dayCount - Absolute days between the photo dates.
 * @param props.unit - The display unit.
 * @returns The centered delta summary.
 */
function CompareDelta({ deltaKg, dayCount, unit }: CompareDeltaProps) {
	let deltaText: string | null = null;
	if (deltaKg !== null) {
		const magnitude = toDisplay(Math.abs(deltaKg), unit);
		const sign = deltaKg > 0 ? "+" : deltaKg < 0 ? "-" : "";
		deltaText = `${sign}${formatNumber(magnitude)} ${unitSymbol(unit)}`;
	}

	return (
		<div className="flex min-w-14 flex-col items-center justify-center gap-1 self-center text-center">
			<span className="text-sm font-semibold tabular-nums">
				{deltaText ?? "—"}
			</span>
			{dayCount !== null ? (
				<span className="text-xs text-muted-foreground">
					{m.compare_days({ count: dayCount })}
				</span>
			) : null}
		</div>
	);
}

/**
 * Side-by-side comparison of two progress photos with weights and deltas.
 *
 * @returns The compare button and its dialog.
 */
export function PhotoCompare() {
	const { data: photos = [] } = usePhotos();
	const { data: entries = [] } = useWeights();
	const unit = useWeightUnit();
	const [open, setOpen] = useState(false);
	const [leftId, setLeftId] = useState("");
	const [rightId, setRightId] = useState("");
	const [view, setView] = useState<"side" | "slider">("side");
	const [slider, setSlider] = useState(50);
	const { onCloseAutoFocus } = useFocusReturn(open);

	useEffect(() => {
		if (!open || photos.length < 2) {
			return;
		}
		const ids = new Set(photos.map((photo) => photo.id));
		if (ids.has(leftId) && ids.has(rightId) && leftId !== rightId) return;
		const pair = pickDefaultComparePair(photos);
		if (!pair) return;
		setLeftId(pair.leftId);
		setRightId(pair.rightId);
	}, [open, photos, leftId, rightId]);

	const weightsByDate = useMemo(
		() => new Map(entries.map((entry) => [entry.date, entry.weightKg])),
		[entries],
	);

	const left = photos.find((photo) => photo.id === leftId);
	const right = photos.find((photo) => photo.id === rightId);
	const disabled = photos.length < 2;

	const leftWeightKg = left ? weightsByDate.get(left.takenOn) : undefined;
	const rightWeightKg = right ? weightsByDate.get(right.takenOn) : undefined;
	const deltaKg =
		leftWeightKg !== undefined && rightWeightKg !== undefined
			? rightWeightKg - leftWeightKg
			: null;
	const dayCount =
		left && right
			? Math.abs(
					Math.round(
						(parseIsoDate(right.takenOn).getTime() -
							parseIsoDate(left.takenOn).getTime()) /
							MS_PER_DAY,
					),
				)
			: null;

	return (
		<>
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={disabled}
				title={disabled ? m.compare_need_two() : undefined}
				onClick={() => setOpen(true)}
			>
				<Columns2 className="size-4" aria-hidden="true" />
				{m.compare()}
			</Button>

			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent
					className="max-h-[calc(100dvh-2rem)] max-w-3xl overflow-y-auto"
					onCloseAutoFocus={onCloseAutoFocus}
				>
					<DialogHeader>
						<DialogTitle>{m.compare()}</DialogTitle>
						<DialogDescription>{m.compare_hint()}</DialogDescription>
					</DialogHeader>

					<div className="grid grid-cols-2 gap-3">
						<Select
							value={leftId}
							onValueChange={(value) => {
								// The other select's photo is disabled, guard state changes too.
								if (value && value !== rightId) setLeftId(value);
							}}
						>
							<SelectTrigger className="w-full" aria-label={m.photo_a()}>
								<SelectValue placeholder={m.photo_a()} />
							</SelectTrigger>
							<SelectContent>
								{photos.map((photo) => (
									<SelectItem
										key={photo.id}
										value={photo.id}
										disabled={photo.id === rightId}
									>
										{photoOptionLabel(photo)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<Select
							value={rightId}
							onValueChange={(value) => {
								if (value && value !== leftId) setRightId(value);
							}}
						>
							<SelectTrigger className="w-full" aria-label={m.photo_b()}>
								<SelectValue placeholder={m.photo_b()} />
							</SelectTrigger>
							<SelectContent>
								{photos.map((photo) => (
									<SelectItem
										key={photo.id}
										value={photo.id}
										disabled={photo.id === leftId}
									>
										{photoOptionLabel(photo)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<ToggleGroup
						type="single"
						size="sm"
						value={view}
						onValueChange={(value) => {
							if (value) {
								setView(value as "side" | "slider");
							}
						}}
						aria-label={m.compare_view()}
					>
						<ToggleGroupItem value="side">
							{m.compare_side_by_side()}
						</ToggleGroupItem>
						<ToggleGroupItem value="slider">
							{m.compare_slider()}
						</ToggleGroupItem>
					</ToggleGroup>

					{view === "side" ? (
						<div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 sm:gap-3">
							<div className="space-y-2">
								{left ? (
									<>
										<img
											src={left.url}
											alt={m.photo_alt({
												date: formatDate(left.takenOn, "long"),
											})}
											loading="lazy"
											decoding="async"
											className="aspect-[3/4] w-full rounded-lg border object-cover"
										/>
										<PhotoMeta
											date={left.takenOn}
											weightKg={leftWeightKg}
											unit={unit}
										/>
									</>
								) : null}
							</div>

							<CompareDelta deltaKg={deltaKg} dayCount={dayCount} unit={unit} />

							<div className="space-y-2">
								{right ? (
									<>
										<img
											src={right.url}
											alt={m.photo_alt({
												date: formatDate(right.takenOn, "long"),
											})}
											loading="lazy"
											decoding="async"
											className="aspect-[3/4] w-full rounded-lg border object-cover"
										/>
										<PhotoMeta
											date={right.takenOn}
											weightKg={rightWeightKg}
											unit={unit}
										/>
									</>
								) : null}
							</div>
						</div>
					) : (
						<div className="space-y-3">
							<div className="relative mx-auto w-full max-w-sm overflow-hidden rounded-lg border bg-muted">
								{right ? (
									<img
										src={right.url}
										alt={m.photo_alt({
											date: formatDate(right.takenOn, "long"),
										})}
										loading="lazy"
										decoding="async"
										className="aspect-[3/4] w-full object-cover"
									/>
								) : null}
								{left ? (
									<img
										src={left.url}
										alt={m.photo_alt({
											date: formatDate(left.takenOn, "long"),
										})}
										loading="lazy"
										decoding="async"
										className="pointer-events-none absolute inset-0 h-full w-full object-cover"
										style={{
											clipPath: `inset(0 ${100 - slider}% 0 0)`,
										}}
									/>
								) : null}
								<div
									aria-hidden="true"
									className="pointer-events-none absolute inset-y-0 w-0.5 bg-background shadow-[0_0_0_1px_rgba(0,0,0,0.3)]"
									style={{ left: `${slider}%` }}
								/>
								<input
									type="range"
									min={0}
									max={100}
									step={1}
									value={slider}
									onChange={(event) => setSlider(Number(event.target.value))}
									aria-label={m.compare_slider_label()}
									className="absolute inset-x-3 bottom-3 z-10 w-[calc(100%-1.5rem)] cursor-ew-resize accent-primary"
								/>
							</div>
							<div className="mx-auto grid max-w-sm grid-cols-[1fr_auto_1fr] items-center gap-2">
								<div>
									{left ? (
										<PhotoMeta
											date={left.takenOn}
											weightKg={leftWeightKg}
											unit={unit}
										/>
									) : null}
								</div>
								<CompareDelta
									deltaKg={deltaKg}
									dayCount={dayCount}
									unit={unit}
								/>
								<div>
									{right ? (
										<PhotoMeta
											date={right.takenOn}
											weightKg={rightWeightKg}
											unit={unit}
										/>
									) : null}
								</div>
							</div>
						</div>
					)}
				</DialogContent>
			</Dialog>
		</>
	);
}

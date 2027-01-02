import { Columns2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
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
import { Skeleton } from "#/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { QueryErrorAlert } from "#/features/dashboard/components/QueryErrorAlert";
import type { WeightPoint } from "#/features/progress/calc";
import { useWeightUnit } from "#/features/settings/queries";
import type { WeightUnit } from "#/features/settings/schemas";
import { useWeights } from "#/features/weights/queries";
import { useFocusReturn } from "#/hooks/use-focus-return";
import { parseIsoDate } from "#/lib/dates";
import { formatDate, formatNumber } from "#/lib/format";
import { formatWeight, toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { isPhotoNotFoundError } from "../hooks/photo-not-found";
import { usePhotoUrlRecovery } from "../hooks/use-photo-url-recovery";
import { nearestWeight } from "../nearest-weight";
import { usePhoto, usePhotoPickerOptions } from "../queries";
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

type ComparePair = { leftId: string; rightId: string };
type CompareOption = { id: string; angle?: PhotoAngle | null };

/**
 * Validates the chosen pair against the available photos. When one photo was
 * deleted, the other one stays and gets a new partner, preferably with the same
 * angle. Without a valid choice the default pair is used.
 *
 * @param options - Photo options ordered newest first.
 * @param chosen - The user's last choice, or null.
 * @returns A pair of available photos, or null with fewer than two photos.
 */
export function resolveComparePair(
	options: CompareOption[],
	chosen: ComparePair | null,
): ComparePair | null {
	if (!chosen || options.length < 2) return pickDefaultComparePair(options);
	const left = options.find((option) => option.id === chosen.leftId);
	const right = options.find((option) => option.id === chosen.rightId);
	if (left && right) return chosen;
	const kept = left ?? right;
	if (!kept) return pickDefaultComparePair(options);
	const others = options.filter((option) => option.id !== kept.id);
	const partner =
		others.find((option) => kept.angle && option.angle === kept.angle) ??
		others[0];
	return left
		? { leftId: left.id, rightId: partner.id }
		: { leftId: partner.id, rightId: kept.id };
}

type PhotoMetaProps = {
	date: string;
	weight: WeightPoint | null;
	unit: WeightUnit;
};

/**
 * Caption under a compared photo with the date and the matching weight.
 *
 * @param props.date - The photo's plain date.
 * @param props.weight - The closest weight entry, if one is near enough. Its
 *   date is named when it differs from the photo's.
 * @param props.unit - The display unit.
 * @returns The photo metadata lines.
 */
function PhotoMeta({ date, weight, unit }: PhotoMetaProps) {
	return (
		<div className="space-y-1 text-center text-sm">
			<p className="font-medium">{formatDate(date, "medium")}</p>
			{weight === null ? (
				<p className="text-muted-foreground" title={m.compare_no_weight_hint()}>
					<span aria-hidden="true">—</span>
					<span className="sr-only">{m.compare_no_weight_hint()}</span>
				</p>
			) : (
				<p className="text-muted-foreground">
					{weight.date === date
						? formatWeight(weight.weightKg, unit)
						: m.compare_weight_on({
								weight: formatWeight(weight.weightKg, unit),
								date: formatDate(weight.date, "medium"),
							})}
				</p>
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

type ComparePhotoProps = {
	photo: ReturnType<typeof usePhoto>;
	/** Renders the image once the photo is available. */
	children: ReactNode;
};

/**
 * Loading, error, and deleted states for one compared photo.
 *
 * @param props.photo - The single photo query.
 * @param props.children - The loaded image.
 * @returns The image or its placeholder state.
 */
function ComparePhotoState({ photo, children }: ComparePhotoProps) {
	if (isPhotoNotFoundError(photo.error)) {
		return (
			<p
				role="alert"
				className="flex aspect-[3/4] w-full items-center justify-center rounded-lg border border-dashed p-3 text-center text-sm text-muted-foreground"
			>
				{m.photo_unavailable()}
			</p>
		);
	}
	if (photo.data) return children;
	if (photo.isError) {
		return (
			<QueryErrorAlert
				className="aspect-[3/4] w-full justify-center p-3"
				onRetry={() => void photo.refetch()}
				retrying={photo.isFetching}
			/>
		);
	}
	return (
		<div>
			<p className="sr-only">{m.loading()}</p>
			<Skeleton className="aspect-[3/4] w-full" />
		</div>
	);
}

/**
 * Side-by-side comparison of two progress photos with weights and deltas. The
 * pickers use lightweight options; only the two selected photos are signed and
 * downloaded, and only while the dialog is open.
 *
 * @returns The compare button and its dialog.
 */
export function PhotoCompare() {
	const picker = usePhotoPickerOptions();
	const { refetch: refetchOptions } = picker;
	const photos = picker.data ?? [];
	const { data: entries = [] } = useWeights();
	const unit = useWeightUnit();
	const [open, setOpen] = useState(false);
	const [chosen, setChosen] = useState<ComparePair | null>(null);
	const [view, setView] = useState<"side" | "slider">("side");
	const [slider, setSlider] = useState(50);
	const { onCloseAutoFocus } = useFocusReturn(open);

	const pair = resolveComparePair(photos, chosen);
	const leftId = pair?.leftId ?? "";
	const rightId = pair?.rightId ?? "";
	const leftPhoto = usePhoto(open ? leftId : null);
	const rightPhoto = usePhoto(open ? rightId : null);
	const recoverLeftUrl = usePhotoUrlRecovery(leftPhoto.refetch);
	const recoverRightUrl = usePhotoUrlRecovery(rightPhoto.refetch);

	// A photo deleted elsewhere is still offered by outdated options.
	const isPhotoMissing =
		isPhotoNotFoundError(leftPhoto.error) ||
		isPhotoNotFoundError(rightPhoto.error);
	useEffect(() => {
		if (isPhotoMissing) void refetchOptions();
	}, [isPhotoMissing, refetchOptions]);

	const left = photos.find((photo) => photo.id === leftId);
	const right = photos.find((photo) => photo.id === rightId);
	// After a failed load the dialog opens anyway and offers a retry.
	const optionsFailed = picker.isError && !picker.data;
	const needsPhotos = picker.data !== undefined && photos.length < 2;
	const bothLoaded = Boolean(
		leftPhoto.data && rightPhoto.data && !isPhotoMissing,
	);

	const leftWeight = left ? nearestWeight(entries, left.takenOn) : null;
	const rightWeight = right ? nearestWeight(entries, right.takenOn) : null;
	const deltaKg =
		leftWeight && rightWeight
			? rightWeight.weightKg - leftWeight.weightKg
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
				disabled={photos.length < 2 && !optionsFailed}
				title={needsPhotos ? m.compare_need_two() : undefined}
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

					{optionsFailed ? (
						<QueryErrorAlert
							onRetry={() => void refetchOptions()}
							retrying={picker.isFetching}
						/>
					) : needsPhotos ? (
						<p className="text-sm text-muted-foreground">
							{m.compare_need_two()}
						</p>
					) : null}

					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<Select
							value={leftId}
							onValueChange={(value) => {
								// The other select's photo is disabled, guard state changes too.
								if (value && value !== rightId) {
									setChosen({ leftId: value, rightId });
								}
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
								if (value && value !== leftId) {
									setChosen({ leftId, rightId: value });
								}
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

					{/* The slider needs both images; until then show each photo's state. */}
					{view === "side" || !bothLoaded ? (
						<div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 sm:gap-3">
							<div className="space-y-2">
								{left ? (
									<>
										<ComparePhotoState photo={leftPhoto}>
											<img
												src={leftPhoto.data?.url}
												onError={() => recoverLeftUrl(left.id)}
												alt={m.photo_alt({
													date: formatDate(left.takenOn, "long"),
												})}
												decoding="async"
												className="aspect-[3/4] w-full rounded-lg border object-cover"
											/>
										</ComparePhotoState>
										<PhotoMeta
											date={left.takenOn}
											weight={leftWeight}
											unit={unit}
										/>
									</>
								) : null}
							</div>

							<CompareDelta deltaKg={deltaKg} dayCount={dayCount} unit={unit} />

							<div className="space-y-2">
								{right ? (
									<>
										<ComparePhotoState photo={rightPhoto}>
											<img
												src={rightPhoto.data?.url}
												onError={() => recoverRightUrl(right.id)}
												alt={m.photo_alt({
													date: formatDate(right.takenOn, "long"),
												})}
												decoding="async"
												className="aspect-[3/4] w-full rounded-lg border object-cover"
											/>
										</ComparePhotoState>
										<PhotoMeta
											date={right.takenOn}
											weight={rightWeight}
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
										src={rightPhoto.data?.url}
										onError={() => recoverRightUrl(right.id)}
										alt={m.photo_alt({
											date: formatDate(right.takenOn, "long"),
										})}
										decoding="async"
										className="aspect-[3/4] w-full object-cover"
									/>
								) : null}
								{left ? (
									<img
										src={leftPhoto.data?.url}
										onError={() => recoverLeftUrl(left.id)}
										alt={m.photo_alt({
											date: formatDate(left.takenOn, "long"),
										})}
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
											weight={leftWeight}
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
											weight={rightWeight}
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

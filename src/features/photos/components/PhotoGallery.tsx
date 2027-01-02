import { Images } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { LoadMore } from "#/components/LoadMore";
import { Skeleton } from "#/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { QueryErrorAlert } from "#/features/dashboard/components/QueryErrorAlert";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";
import { usePhotoSelection } from "../hooks/use-photo-selection";
import { usePhotoUrlRecovery } from "../hooks/use-photo-url-recovery";
import { photoThumbSrc } from "../photo-src";
import { usePhotoPickerOptions, usePhotosPage } from "../queries";
import type { PhotoAngleFilter } from "../schemas";
import type { PhotoWithUrl } from "../server/photos.service";
import { AddPhotoButton } from "./AddPhotoButton";
import { PhotoLightbox } from "./PhotoLightbox";
import { angleLabel } from "./photo-labels";

const SKELETON_KEYS = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"];
type AngleFilter = "ALL" | PhotoAngleFilter;

const ANGLE_FILTERS: ReadonlyArray<{
	value: AngleFilter;
	label: () => string;
	/** Full name when the visible label is shortened. */
	ariaLabel?: () => string;
}> = [
	{ value: "ALL", label: () => m.photo_filter_all() },
	{ value: "FRONT", label: () => m.photo_angle_front() },
	{ value: "SIDE", label: () => m.photo_angle_side() },
	{ value: "BACK", label: () => m.photo_angle_back() },
	{
		value: "NONE",
		label: () => m.photo_angle_none_short(),
		ariaLabel: () => m.photo_angle_untagged(),
	},
];

/**
 * Grid and lightbox for the user's progress photos. Photos are filtered on the
 * server and loaded page by page.
 *
 * @returns The photo gallery page content.
 */
export function PhotoGallery() {
	const [angleFilter, setAngleFilter] = useState<AngleFilter>("ALL");
	const galleryRef = useRef<HTMLDivElement>(null);
	const query = usePhotosPage(
		angleFilter === "ALL" ? {} : { angle: angleFilter },
	);
	const { fetchNextPage, isFetching, refetch } = query;
	const hasMore = Boolean(query.hasNextPage);
	const photos = useMemo(
		() => query.data?.pages.flatMap((page) => page.items) ?? [],
		[query.data],
	);
	const recoverUrl = usePhotoUrlRecovery(refetch);

	// An empty filter result does not tell whether the user has any photos; the
	// unfiltered picker options do.
	const { data: allPhotos } = usePhotoPickerOptions();
	const isEmpty = query.data !== undefined && photos.length === 0 && !hasMore;
	const hasNoPhotos =
		isEmpty && (angleFilter === "ALL" || allPhotos?.length === 0);
	// The filter is hidden without photos, so the next upload must not meet a
	// leftover selection.
	if (hasNoPhotos && angleFilter !== "ALL") setAngleFilter("ALL");

	const matchesFilter = useCallback(
		(photo: PhotoWithUrl) =>
			angleFilter === "ALL" || (photo.angle ?? "NONE") === angleFilter,
		[angleFilter],
	);
	const { selectedId, setSelectedId, detachedPhoto } = usePhotoSelection(
		photos,
		{ hasMore, matchesFilter },
	);

	const loadMore = useCallback(() => {
		// Fetching a page during a refetch would cancel that refetch.
		if (hasMore && !isFetching) void fetchNextPage();
	}, [hasMore, isFetching, fetchNextPage]);

	const groups = useMemo(() => {
		const map = new Map<string, PhotoWithUrl[]>();
		for (const photo of photos) {
			const key = photo.takenOn.slice(0, 7);
			const bucket = map.get(key) ?? [];
			bucket.push(photo);
			map.set(key, bucket);
		}
		return [...map.entries()];
	}, [photos]);

	const openPhoto = (photo: PhotoWithUrl) => {
		setSelectedId(photo.id);
	};

	const focusFallback = useCallback(
		() =>
			galleryRef.current?.querySelector<HTMLElement>("[data-photo-thumb]") ??
			galleryRef.current,
		[],
	);

	return (
		<>
			<div ref={galleryRef} tabIndex={-1} className="space-y-8 outline-none">
				{hasNoPhotos ? (
					<div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
						<Images
							className="size-8 text-muted-foreground"
							aria-hidden="true"
						/>
						<p className="font-medium">{m.no_photos_yet()}</p>
						<p className="max-w-sm text-sm text-muted-foreground">
							{m.add_photo_empty_hint()}
						</p>
						<AddPhotoButton />
					</div>
				) : (
					<ToggleGroup
						type="single"
						size="sm"
						value={angleFilter}
						onValueChange={(next) => {
							const option = ANGLE_FILTERS.find(({ value }) => value === next);
							if (option) {
								setAngleFilter(option.value);
								setSelectedId(null);
							}
						}}
						aria-label={m.photo_angle_filter()}
						className="flex flex-wrap gap-1"
					>
						{ANGLE_FILTERS.map(({ value, label, ariaLabel }) => (
							<ToggleGroupItem
								key={value}
								value={value}
								aria-label={ariaLabel?.()}
								className="min-h-10"
							>
								{label()}
							</ToggleGroupItem>
						))}
					</ToggleGroup>
				)}
				{/* Stays mounted so a new filter's state is announced. */}
				<div aria-live="polite" className="empty:absolute">
					{query.isPending ? (
						<>
							<p className="sr-only">{m.loading()}</p>
							<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
								{SKELETON_KEYS.map((key) => (
									<Skeleton key={key} className="aspect-[3/4] w-full" />
								))}
							</div>
						</>
					) : isEmpty && !hasNoPhotos ? (
						<p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
							{m.photo_filter_empty()}
						</p>
					) : null}
				</div>
				{query.isError && !query.isFetchNextPageError ? (
					<QueryErrorAlert
						compact={query.data !== undefined}
						onRetry={() => void refetch()}
						retrying={isFetching}
					/>
				) : null}
				{groups.map(([month, monthPhotos], groupIndex) => (
					<section key={month} className="space-y-3">
						<h2 className="text-sm font-semibold text-muted-foreground">
							{formatDate(`${month}-01`, "monthYear")} ·{" "}
							{/* The last month may continue on the next page. */}
							{hasMore && groupIndex === groups.length - 1
								? m.photos_loaded({ count: monthPhotos.length })
								: m.photo_count({ count: monthPhotos.length })}
						</h2>
						<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
							{monthPhotos.map((photo) => (
								<button
									key={photo.id}
									type="button"
									data-photo-thumb
									className="group relative overflow-hidden rounded-lg border bg-muted text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
									onClick={() => openPhoto(photo)}
								>
									<img
										src={photoThumbSrc(photo)}
										onError={() => recoverUrl(photo.id)}
										alt={m.photo_alt({
											date: formatDate(photo.takenOn, "long"),
										})}
										width={300}
										height={400}
										loading="lazy"
										decoding="async"
										className="aspect-[3/4] w-full object-cover transition group-hover:scale-105"
									/>
									<span className="absolute top-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-xs font-medium text-white">
										{angleLabel(photo.angle)}
									</span>
									<span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-2 pt-6 pb-1 text-xs text-white">
										{formatDate(photo.takenOn, "long")}
									</span>
								</button>
							))}
						</div>
					</section>
				))}
				{query.data && !isEmpty ? (
					<LoadMore
						status={m.photos_loaded({ count: photos.length })}
						hasMore={hasMore}
						isFetching={isFetching}
						isError={query.isFetchNextPageError}
						onLoadMore={loadMore}
					/>
				) : null}
			</div>

			<PhotoLightbox
				photos={photos}
				detachedPhoto={detachedPhoto}
				hasMore={hasMore}
				isLoadingMore={isFetching}
				loadMoreFailed={query.isFetchNextPageError}
				onLoadMore={loadMore}
				selectedId={selectedId}
				onSelectedIdChange={setSelectedId}
				focusFallback={focusFallback}
			/>
		</>
	);
}

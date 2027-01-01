import { Images } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { Button } from "#/components/ui/button";
import { Skeleton } from "#/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";
import { usePhotos } from "../queries";
import type { PhotoAngle } from "../schemas";
import type { PhotoWithUrl } from "../server/photos.service";
import { AddPhotoButton } from "./AddPhotoButton";
import { PhotoLightbox } from "./PhotoLightbox";

const SKELETON_KEYS = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"];
type AngleFilter = "ALL" | "UNTAGGED" | PhotoAngle;

/**
 * Returns the localized label for a photo angle, or "Untagged" when null.
 *
 * @param angle - Photo angle or null.
 * @returns Display label.
 */
function angleLabel(angle: PhotoAngle | null | undefined): string {
	if (angle === "FRONT") return m.photo_angle_front();
	if (angle === "SIDE") return m.photo_angle_side();
	if (angle === "BACK") return m.photo_angle_back();
	return m.photo_angle_untagged();
}

/**
 * Grid and lightbox for the user's progress photos.
 *
 * @returns The photo gallery page content.
 */
export function PhotoGallery() {
	const { data: photos = [], isLoading, isError, refetch } = usePhotos();
	const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
	const [angleFilter, setAngleFilter] = useState<AngleFilter>("ALL");
	const galleryRef = useRef<HTMLDivElement>(null);

	const filteredPhotos = useMemo(() => {
		if (angleFilter === "ALL") return photos;
		if (angleFilter === "UNTAGGED") {
			return photos.filter((photo) => !photo.angle);
		}
		return photos.filter((photo) => photo.angle === angleFilter);
	}, [photos, angleFilter]);

	const groups = useMemo(() => {
		const map = new Map<string, PhotoWithUrl[]>();
		for (const photo of filteredPhotos) {
			const key = photo.takenOn.slice(0, 7);
			const bucket = map.get(key) ?? [];
			bucket.push(photo);
			map.set(key, bucket);
		}
		return [...map.entries()];
	}, [filteredPhotos]);

	const openPhoto = (photo: PhotoWithUrl) => {
		setSelectedIndex(filteredPhotos.findIndex((item) => item.id === photo.id));
	};

	const focusFallback = useCallback(
		() =>
			galleryRef.current?.querySelector<HTMLElement>("[data-photo-thumb]") ??
			galleryRef.current,
		[],
	);

	if (isLoading) {
		return (
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
				{SKELETON_KEYS.map((key) => (
					<Skeleton key={key} className="aspect-[3/4] w-full" />
				))}
			</div>
		);
	}

	if (isError) {
		return (
			<div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-8 text-sm">
				<p className="text-muted-foreground">{m.query_error()}</p>
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={() => {
						void refetch();
					}}
				>
					{m.retry()}
				</Button>
			</div>
		);
	}

	if (photos.length === 0) {
		return (
			<div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
				<Images className="size-8 text-muted-foreground" aria-hidden="true" />
				<p className="font-medium">{m.no_photos_yet()}</p>
				<p className="max-w-sm text-sm text-muted-foreground">
					{m.add_photo_empty_hint()}
				</p>
				<AddPhotoButton />
			</div>
		);
	}

	return (
		<>
			<div ref={galleryRef} tabIndex={-1} className="space-y-8 outline-none">
				<ToggleGroup
					type="single"
					size="sm"
					value={angleFilter}
					onValueChange={(next) => {
						if (
							next === "ALL" ||
							next === "FRONT" ||
							next === "SIDE" ||
							next === "BACK" ||
							next === "UNTAGGED"
						) {
							setAngleFilter(next);
							setSelectedIndex(null);
						}
					}}
					aria-label={m.photo_angle_filter()}
					className="flex flex-wrap gap-1"
				>
					<ToggleGroupItem value="ALL" className="min-h-10">
						{m.photo_filter_all()}
					</ToggleGroupItem>
					<ToggleGroupItem value="FRONT" className="min-h-10">
						{m.photo_angle_front()}
					</ToggleGroupItem>
					<ToggleGroupItem value="SIDE" className="min-h-10">
						{m.photo_angle_side()}
					</ToggleGroupItem>
					<ToggleGroupItem value="BACK" className="min-h-10">
						{m.photo_angle_back()}
					</ToggleGroupItem>
					<ToggleGroupItem value="UNTAGGED" className="min-h-10">
						{m.photo_angle_untagged()}
					</ToggleGroupItem>
				</ToggleGroup>
				{filteredPhotos.length === 0 ? (
					<p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
						{m.photo_filter_empty()}
					</p>
				) : null}
				{groups.map(([month, monthPhotos]) => (
					<section key={month} className="space-y-3">
						<h2 className="text-sm font-semibold text-muted-foreground">
							{formatDate(`${month}-01`, "monthYear")} ·{" "}
							{m.photo_count({ count: monthPhotos.length })}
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
										src={photo.url}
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
									<span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-2 pt-6 pb-1 text-xs text-white transition md:opacity-0 md:group-hover:opacity-100 md:group-focus-visible:opacity-100">
										{formatDate(photo.takenOn, "long")}
									</span>
								</button>
							))}
						</div>
					</section>
				))}
			</div>

			<PhotoLightbox
				photos={filteredPhotos}
				index={selectedIndex}
				onIndexChange={setSelectedIndex}
				focusFallback={focusFallback}
			/>
		</>
	);
}

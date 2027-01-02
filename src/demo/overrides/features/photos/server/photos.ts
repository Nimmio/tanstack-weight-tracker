import { z } from "zod";
import { DEMO_USER_ID } from "#/demo/sample-data";
import { drawFigure } from "#/demo/sample-figure";
import { demoFn, demoFnWithInput } from "#/demo/server-fn";
import { type DemoPhoto, readState, updateState } from "#/demo/store";
import { dropUpload, findUpload } from "#/demo/uploads";
import {
	decodePhotoCursor,
	encodePhotoCursor,
	PHOTO_PAGE_DEFAULT_LIMIT,
} from "#/features/photos/pagination";
import {
	confirmUploadSchema,
	getPhotoSchema,
	listPhotosForDaySchema,
	listPhotosPageSchema,
	relinkPhotosSchema,
	requestUploadSchema,
	updatePhotoDateSchema,
} from "#/features/photos/schemas";
import type * as real from "#/features/photos/server/photos";
import type { PhotoDay, PhotoDto } from "#/features/photos/server/photos.repo";
import { AppError } from "#/lib/errors";
import { sniffImageType } from "#/lib/image-sniff";
import { buildPhotoKey, MAX_PHOTOS_PER_USER } from "#/lib/s3-keys";
import { idSchema } from "#/lib/validation";

type Position = Pick<PhotoDto, "takenOn" | "createdAt" | "id">;

/**
 * Compares photos in display order: newest day first, then newest upload.
 *
 * @param a - First photo.
 * @param b - Second photo.
 * @returns A negative number when `a` comes first.
 */
function displayOrder(a: Position, b: Position): number {
	for (const key of ["takenOn", "createdAt", "id"] as const) {
		if (a[key] !== b[key]) return a[key] > b[key] ? -1 : 1;
	}
	return 0;
}

function sortedPhotos(): DemoPhoto[] {
	return [...readState().photos].sort(displayOrder);
}

function toDto({ sample: _sample, ...photo }: DemoPhoto): PhotoDto {
	return photo;
}

/**
 * Adds the image itself: a drawing for sample photos, the file for uploads.
 *
 * @param photo - A stored photo.
 * @returns The photo as the server sends it.
 */
function withUrl(photo: DemoPhoto) {
	const url = photo.sample
		? drawFigure(photo.sample)
		: (findUpload(photo.s3Key)?.url ?? "");
	return { ...toDto(photo), url, thumbUrl: null };
}

function notFound(): AppError {
	return new AppError("Not found", "NOT_FOUND");
}

/** Issues a key for an upload that stays in the browser. */
export const requestPhotoUpload = demoFnWithInput<
	typeof real.requestPhotoUpload
>()(requestUploadSchema, ({ contentType, reuseKey }) => {
	if (readState().photos.length >= MAX_PHOTOS_PER_USER) {
		throw new AppError("Storage limit reached", "CONFLICT");
	}
	const key = reuseKey ?? buildPhotoKey(DEMO_USER_ID, contentType);
	return { key, url: key };
});

/** Creates the photo row for a received file. */
export const confirmPhotoUpload = demoFnWithInput<
	typeof real.confirmPhotoUpload
>()(confirmUploadSchema, async (data) => {
	const upload = findUpload(data.key);
	if (!upload) throw notFound();
	const header = await upload.file.slice(0, 32).arrayBuffer();
	if (sniffImageType(new Uint8Array(header)) !== data.contentType) {
		dropUpload(data.key);
		throw new AppError("Invalid upload", "INVALID");
	}
	return updateState((draft) => {
		if (
			data.weightEntryId &&
			!draft.weights.some(({ id }) => id === data.weightEntryId)
		) {
			throw notFound();
		}
		// A repeated upload of the same photo must not add it twice.
		const existing = draft.photos.find(
			({ createdAt, sizeBytes }) =>
				createdAt === data.createdAt && sizeBytes === upload.file.size,
		);
		if (existing) return toDto(existing);
		const photo: DemoPhoto = {
			id: crypto.randomUUID(),
			s3Key: data.key,
			takenOn: data.takenOn,
			weightEntryId: data.weightEntryId ?? null,
			angle: data.angle ?? null,
			note: data.note ?? null,
			contentType: data.contentType,
			sizeBytes: upload.file.size,
			createdAt: data.createdAt ?? new Date().toISOString(),
			sample: null,
		};
		draft.photos.push(photo);
		return toDto(photo);
	});
});

/** Changes the date, angle, and note of a photo. */
export const updatePhotoDate = demoFnWithInput<typeof real.updatePhotoDate>()(
	updatePhotoDateSchema,
	(data) =>
		updateState((draft) => {
			const photo = draft.photos.find(({ id }) => id === data.id);
			if (!photo) throw notFound();
			photo.takenOn = data.takenOn;
			if (data.angle !== undefined) photo.angle = data.angle;
			if (data.note !== undefined) photo.note = data.note;
			return toDto(photo);
		}),
);

/** Links photos to an entry again after its deletion was undone. */
export const relinkPhotos = demoFnWithInput<typeof real.relinkPhotos>()(
	relinkPhotosSchema,
	({ photoIds, weightEntryId }) =>
		updateState((draft) => {
			const ids = new Set(photoIds);
			const photos = draft.photos.filter(({ id }) => ids.has(id));
			if (
				photos.length !== ids.size ||
				!draft.weights.some(({ id }) => id === weightEntryId)
			) {
				throw notFound();
			}
			for (const photo of photos) photo.weightEntryId = weightEntryId;
			return { linked: photos.length };
		}),
);

/** Deletes a photo and its file. */
export const removePhoto = demoFnWithInput<typeof real.removePhoto>()(
	z.object({ id: idSchema }),
	(data) => {
		const key = updateState((draft) => {
			const photo = draft.photos.find(({ id }) => id === data.id);
			if (!photo) throw notFound();
			draft.photos = draft.photos.filter(({ id }) => id !== data.id);
			return photo.s3Key;
		});
		dropUpload(key);
		return { removed: true };
	},
);

/** Lists one page of photos. */
export const listPhotosPage = demoFnWithInput<typeof real.listPhotosPage>()(
	listPhotosPageSchema,
	({ cursor, limit = PHOTO_PAGE_DEFAULT_LIMIT, angle, from, to }) => {
		const position = cursor ? decodePhotoCursor(cursor) : null;
		const remaining = sortedPhotos().filter(
			(photo) =>
				(!angle || photo.angle === (angle === "NONE" ? null : angle)) &&
				(!from || photo.takenOn >= from) &&
				(!to || photo.takenOn <= to) &&
				(!position || displayOrder(photo, position) > 0),
		);
		const page = remaining.slice(0, limit);
		const last = page.at(-1);
		return {
			items: page.map(withUrl),
			nextCursor:
				last && remaining.length > limit ? encodePhotoCursor(last) : null,
		};
	},
);

/** Counts the photos of each day. */
export const listPhotoDays = demoFn<typeof real.listPhotoDays>(() => {
	const days = new Map<string, PhotoDay>();
	for (const { id, takenOn } of sortedPhotos()) {
		const day = days.get(takenOn);
		if (day) day.count += 1;
		else days.set(takenOn, { date: takenOn, count: 1, firstPhotoId: id });
	}
	return [...days.values()];
});

/** Lists the photos of one day. */
export const listPhotosForDay = demoFnWithInput<typeof real.listPhotosForDay>()(
	listPhotosForDaySchema,
	({ date }) =>
		sortedPhotos()
			.filter(({ takenOn }) => takenOn === date)
			.map(withUrl),
);

/** Loads one photo. */
export const getPhoto = demoFnWithInput<typeof real.getPhoto>()(
	getPhotoSchema,
	(data) => {
		const photo = readState().photos.find(({ id }) => id === data.id);
		if (!photo) throw notFound();
		return withUrl(photo);
	},
);

/** Lists the photos for pickers, without images. */
export const listPhotoPickerOptions = demoFn<
	typeof real.listPhotoPickerOptions
>(() =>
	sortedPhotos().map(({ id, takenOn, angle, weightEntryId }) => ({
		id,
		takenOn,
		angle,
		weightEntryId,
	})),
);

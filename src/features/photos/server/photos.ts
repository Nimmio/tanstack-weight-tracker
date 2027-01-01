import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { assertRateLimit, productionLimit } from "#/lib/limits";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import { idSchema } from "#/lib/validation";
import {
	confirmUploadSchema,
	getPhotoSchema,
	listPhotosForDaySchema,
	listPhotosPageSchema,
	relinkPhotosSchema,
	requestUploadSchema,
	updatePhotoDateSchema,
} from "../schemas";
import {
	confirmUploadForUser,
	getPhotoForUser,
	listPhotoDaysForUser,
	listPhotoPickerOptionsForUser,
	listPhotosForDayForUser,
	listPhotosForUser,
	listPhotosPageForUser,
	relinkPhotosForUser,
	removePhotoForUser,
	requestUploadForUser,
	updatePhotoDateForUser,
} from "./photos.service";

/** Issues a presigned PUT under the current user's prefix. */
export const requestPhotoUpload = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(requestUploadSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		await assertRateLimit(
			`photo-upload:${user.id}`,
			3600,
			productionLimit(60, 10_000),
			"Too many uploads. Try again later.",
		);
		return requestUploadForUser(user.id, data);
	});

/** Confirms an upload and creates the photo row. */
export const confirmPhotoUpload = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(confirmUploadSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		// Confirmations are cheap but can hit S3; keep the ceiling generous for
		// normal multi-file uploads while still bounding abuse per account.
		await assertRateLimit(
			`photo-confirm:${user.id}`,
			3600,
			productionLimit(120, 10_000),
			"Too many upload confirmations. Try again later.",
		);
		return confirmUploadForUser(user.id, data);
	});

/** Lists the current user's photos with presigned URLs. */
export const listPhotos = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return listPhotosForUser(user.id);
	});

/** Changes a photo's date. */
export const updatePhotoDate = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(updatePhotoDateSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return updatePhotoDateForUser(user.id, data);
	});

/** Re-links photos to a restored weight entry. */
export const relinkPhotos = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(relinkPhotosSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return relinkPhotosForUser(user.id, data);
	});

/** Deletes a photo object and row. */
export const removePhoto = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(z.object({ id: idSchema }))
	.handler(async ({ data }) => {
		const user = await requireUser();
		await removePhotoForUser(user.id, data.id);
		return { removed: true };
	});

/** Lists one page of photos ordered by taken-on date, with presigned URLs. */
export const listPhotosPage = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.validator(listPhotosPageSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return listPhotosPageForUser(user.id, data);
	});

/** Lists photo counts per day for chart markers, without URLs. */
export const listPhotoDays = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return listPhotoDaysForUser(user.id);
	});

/** Lists all photos of one calendar day with presigned URLs. */
export const listPhotosForDay = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.validator(listPhotosForDaySchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return listPhotosForDayForUser(user.id, data);
	});

/** Loads a single photo with a fresh presigned URL. */
export const getPhoto = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.validator(getPhotoSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return getPhotoForUser(user.id, data.id);
	});

/** Lists lightweight photo options for compare pickers, without URLs. */
export const listPhotoPickerOptions = createServerFn({ method: "GET" })
	.middleware([safeErrors])
	.handler(async () => {
		const user = await requireUser();
		return listPhotoPickerOptionsForUser(user.id);
	});

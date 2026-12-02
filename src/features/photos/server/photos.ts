import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import {
	confirmUploadSchema,
	requestUploadSchema,
	updatePhotoDateSchema,
} from "../schemas";
import {
	confirmUploadForUser,
	listPhotosForUser,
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
		return requestUploadForUser(user.id, data);
	});

/** Confirms an upload and creates the photo row. */
export const confirmPhotoUpload = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(confirmUploadSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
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

/** Deletes a photo object and row. */
export const removePhoto = createServerFn({ method: "POST" })
	.middleware([safeErrors])
	.validator(z.object({ id: z.string().min(1) }))
	.handler(async ({ data }) => {
		const user = await requireUser();
		await removePhotoForUser(user.id, data.id);
		return { removed: true };
	});

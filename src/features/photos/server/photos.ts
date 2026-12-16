import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { AppError } from "#/lib/errors";
import { consumeRateLimit } from "#/lib/rate-limit";
import { safeErrors } from "#/lib/safe-errors";
import { requireUser } from "#/lib/session.server";
import {
	confirmUploadSchema,
	relinkPhotosSchema,
	requestUploadSchema,
	updatePhotoDateSchema,
} from "../schemas";
import {
	confirmUploadForUser,
	listPhotosForUser,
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
		const allowed = await consumeRateLimit(
			`photo-upload:${user.id}`,
			3600,
			process.env.NODE_ENV === "production" ? 60 : 10_000,
		);
		if (!allowed) {
			throw new AppError(
				"Too many uploads. Try again later.",
				"TOO_MANY_REQUESTS",
			);
		}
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
	.validator(z.object({ id: z.string().min(1) }))
	.handler(async ({ data }) => {
		const user = await requireUser();
		await removePhotoForUser(user.id, data.id);
		return { removed: true };
	});

import { z } from "zod";
import { upsertGoalSchema } from "#/features/goal/schemas";
import { saveMeasurementSchema } from "#/features/measurements/schemas";
import {
	photoAngleSchema,
	photoContentTypeSchema,
	photoNoteSchema,
} from "#/features/photos/schemas";
import {
	heightCmSchema,
	updateSectionsSchema,
	weightUnitSchema,
} from "#/features/settings/schemas";
import {
	createWeightSchema,
	entryDateSchema,
} from "#/features/weights/schemas";
import { MAX_PHOTO_BYTES, MAX_PHOTOS_PER_USER } from "#/lib/s3-keys";
import { idSchema } from "#/lib/validation";

/** Most weight entries one backup can hold, the same as one account. */
export const MAX_BACKUP_WEIGHTS = 20_000;
const MAX_BACKUP_MEASUREMENTS = 20_000;
const MAX_BACKUP_GOALS = 1_000;

const backupGoalSchema = upsertGoalSchema.extend({
	type: upsertGoalSchema.shape.type.unwrap(),
	status: z.enum(["ACTIVE", "DONE"]),
	createdAt: z.iso.datetime(),
	endedAt: z.iso.datetime().nullable(),
});

const backupPhotoSchema = z.object({
	id: idSchema,
	/** Path of the image inside the archive. */
	file: z.string().max(200),
	takenOn: entryDateSchema,
	weightEntryId: idSchema.nullable(),
	angle: photoAngleSchema.nullable(),
	note: photoNoteSchema.nullable(),
	contentType: photoContentTypeSchema,
	sizeBytes: z.number().int().positive().max(MAX_PHOTO_BYTES),
	createdAt: z.iso.datetime(),
});

/**
 * The part of `weight-tracker.json` that can be restored. Unknown fields such
 * as the account and reminders are dropped while parsing. The image files are
 * read from the archive separately.
 */
export const backupSchema = z.object({
	version: z.literal(1),
	settings: updateSectionsSchema
		.extend({
			weightUnit: weightUnitSchema,
			heightCm: heightCmSchema.nullable(),
		})
		.nullable(),
	goals: z
		.array(backupGoalSchema)
		.max(MAX_BACKUP_GOALS)
		.refine(
			(goals) => goals.filter((goal) => goal.status === "ACTIVE").length <= 1,
		),
	weights: z
		.array(
			createWeightSchema.extend({
				id: idSchema.optional(),
				note: z.string().trim().max(500).nullish(),
			}),
		)
		.max(MAX_BACKUP_WEIGHTS),
	measurements: z.array(saveMeasurementSchema).max(MAX_BACKUP_MEASUREMENTS),
	photos: z.array(backupPhotoSchema).max(MAX_PHOTOS_PER_USER).optional(),
});

/** Server input for restoring a backup. */
export const restoreBackupSchema = z.object({
	backup: backupSchema,
	/** Whether unit, height, and visible sections replace the current ones. */
	applySettings: z.boolean(),
});

export type BackupPhoto = z.infer<typeof backupPhotoSchema>;
export type Backup = z.infer<typeof backupSchema>;
export type RestoreBackupInput = z.infer<typeof restoreBackupSchema>;

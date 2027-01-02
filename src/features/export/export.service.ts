import { prisma } from "#/db";
import {
	type GoalDto,
	getGoalForUser,
	listGoalsForUser,
} from "#/features/goal/server/goal.repo";
import {
	listMeasurementsForUser,
	type MeasurementDto,
} from "#/features/measurements/server/measurements.repo";
import { listPhotos } from "#/features/photos/server/photos.repo";
import { findReminderSetting } from "#/features/reminders/server/reminders.repo";
import { findSettings } from "#/features/settings/server/settings.repo";
import {
	listWeightEntries,
	type WeightEntryDto,
} from "#/features/weights/server/weights.repo";
import { buildCsv } from "#/lib/csv";
import { AppError } from "#/lib/errors";
import { ALLOWED_PHOTO_TYPES, MAX_BYTES_PER_USER } from "#/lib/s3";

/** Hard cap for one export, aligned with the per-user photo storage quota. */
export const MAX_EXPORT_BYTES = MAX_BYTES_PER_USER;

/** A photo included in the export archive. */
export type ExportPhotoFile = {
	id: string;
	s3Key: string;
	file: string;
	takenOn: string;
	contentType: string;
	sizeBytes: number;
	weightEntryId: string | null;
	angle: "FRONT" | "SIDE" | "BACK" | null;
	note: string | null;
	createdAt: string;
};

/** Serializable user-owned data written to weight-tracker.json. */
export type ExportJson = {
	version: 1;
	exportedAt: string;
	user: {
		id: string;
		name: string;
		email: string;
		emailVerified: boolean;
		createdAt: string;
	};
	settings: {
		weightUnit: "KG" | "LB";
		heightCm: number | null;
		locale: string;
		timezone: string | null;
		weeklySummary: boolean;
		lastSummarySentOn: string | null;
		showMeasurements: boolean;
		showBmi: boolean;
		showStreak: boolean;
		showWeekSummary: boolean;
		createdAt: string;
		updatedAt: string;
	} | null;
	goal: GoalDto | null;
	goals: GoalDto[];
	weights: WeightEntryDto[];
	measurements: MeasurementDto[];
	photos: Array<{
		id: string;
		takenOn: string;
		weightEntryId: string | null;
		angle: "FRONT" | "SIDE" | "BACK" | null;
		note: string | null;
		contentType: string;
		sizeBytes: number;
		createdAt: string;
		file: string;
	}>;
	reminders: {
		enabled: boolean;
		timeOfDay: string;
		weekdays: number[];
		timezone: string;
		channel: string;
		lastSentOn: string | null;
		createdAt: string;
		updatedAt: string;
	} | null;
};

/** Complete export bundle used by the streaming ZIP route. */
export type ExportData = {
	json: ExportJson;
	csv: string;
	photos: ExportPhotoFile[];
	totalPhotoBytes: number;
};

/**
 * Builds the weights CSV with kilograms and formula-safe notes.
 *
 * @param weights - Weight entries in ascending date order.
 * @returns CSV text with a header row.
 */
export function buildWeightsCsv(weights: WeightEntryDto[]): string {
	return buildCsv([
		["date", "weight (kg)", "note"],
		...weights.map((entry) => [
			entry.date,
			String(entry.weightKg),
			entry.note ?? "",
		]),
	]);
}

/**
 * Builds the archive path for a photo.
 *
 * @param photo - Photo metadata.
 * @returns A safe relative file path.
 */
function photoFilePath(photo: {
	id: string;
	takenOn: string;
	contentType: string;
}): string {
	const extension =
		ALLOWED_PHOTO_TYPES[
			photo.contentType as keyof typeof ALLOWED_PHOTO_TYPES
		] ?? "bin";
	return `photos/${photo.takenOn}-${photo.id}.${extension}`;
}

/**
 * Collects every user-owned record into a JSON payload, a weights CSV, and the
 * list of photo objects to stream into the archive. Never includes another
 * user's rows or credential secrets.
 *
 * @param userId - The authenticated user's ID.
 * @returns The export bundle.
 * @throws AppError when the user no longer exists.
 */
export async function collectExportData(userId: string): Promise<ExportData> {
	const [user, settings, weights, goal, goals, measurements, photos, reminder] =
		await Promise.all([
			prisma.user.findUnique({
				where: { id: userId },
				select: {
					id: true,
					name: true,
					email: true,
					emailVerified: true,
					createdAt: true,
				},
			}),
			findSettings(userId),
			listWeightEntries(userId),
			getGoalForUser(userId),
			listGoalsForUser(userId),
			listMeasurementsForUser(userId),
			listPhotos(userId),
			findReminderSetting(userId),
		]);
	if (!user) {
		throw new AppError("Not found", "NOT_FOUND");
	}

	const sortedWeights = [...weights].sort((a, b) =>
		a.date.localeCompare(b.date),
	);
	const photoFiles: ExportPhotoFile[] = photos.map((photo) => ({
		id: photo.id,
		s3Key: photo.s3Key,
		file: photoFilePath(photo),
		takenOn: photo.takenOn,
		contentType: photo.contentType,
		sizeBytes: photo.sizeBytes,
		weightEntryId: photo.weightEntryId,
		angle: photo.angle,
		note: photo.note,
		createdAt: photo.createdAt,
	}));
	const json: ExportJson = {
		version: 1,
		exportedAt: new Date().toISOString(),
		user: {
			id: user.id,
			name: user.name,
			email: user.email,
			emailVerified: user.emailVerified,
			createdAt: user.createdAt.toISOString(),
		},
		settings: settings
			? {
					weightUnit: settings.weightUnit,
					heightCm: settings.heightCm,
					locale: settings.locale,
					timezone: settings.timezone,
					weeklySummary: settings.weeklySummary,
					lastSummarySentOn: settings.lastSummarySentOn?.toISOString() ?? null,
					showMeasurements: settings.showMeasurements,
					showBmi: settings.showBmi,
					showStreak: settings.showStreak,
					showWeekSummary: settings.showWeekSummary,
					createdAt: settings.createdAt.toISOString(),
					updatedAt: settings.updatedAt.toISOString(),
				}
			: null,
		goal,
		goals,
		weights: sortedWeights,
		measurements,
		photos: photoFiles.map(({ s3Key: _s3Key, ...metadata }) => metadata),
		reminders: reminder
			? {
					enabled: reminder.enabled,
					timeOfDay: reminder.timeOfDay,
					weekdays: reminder.weekdays,
					timezone: reminder.timezone,
					channel: reminder.channel,
					lastSentOn: reminder.lastSentOn?.toISOString() ?? null,
					createdAt: reminder.createdAt.toISOString(),
					updatedAt: reminder.updatedAt.toISOString(),
				}
			: null,
	};

	return {
		json,
		csv: buildWeightsCsv(sortedWeights),
		photos: photoFiles,
		totalPhotoBytes: photoFiles.reduce(
			(sum, photo) => sum + photo.sizeBytes,
			0,
		),
	};
}

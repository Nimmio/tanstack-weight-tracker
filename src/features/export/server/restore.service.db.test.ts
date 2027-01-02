// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "#/db";

vi.mock("#/env", () => ({
	env: {
		S3_ENDPOINT: "http://localhost:3900",
		S3_REGION: "garage",
		S3_BUCKET: "weight-tracker-photos",
		S3_ACCESS_KEY: "test-access-key",
		S3_SECRET_KEY: "test-secret-key",
		S3_FORCE_PATH_STYLE: true,
	},
}));

import {
	completeGoalAndStartNew,
	upsertGoalForUser,
} from "#/features/goal/server/goal.repo";
import { upsertMeasurement } from "#/features/measurements/server/measurements.repo";
import {
	updateHeightForUser,
	updateSettingsForUser,
} from "#/features/settings/server/settings.repo";
import { createWeightEntry } from "#/features/weights/server/weights.repo";
import { createTestUser, resetDatabase } from "#/test/db";
import { backupSchema } from "../backup-schema";
import { collectExportData } from "../export.service";
import { restoreBackupForUser } from "./restore.service";

/** Fills an account and returns its export, parsed like an uploaded file. */
async function exportOf(userId: string) {
	await createWeightEntry(userId, {
		date: "2026-01-01",
		weightKg: 80.25,
		note: "start",
	});
	await createWeightEntry(userId, { date: "2026-01-02", weightKg: 80 });
	await upsertMeasurement(userId, {
		date: "2026-01-01",
		type: "WAIST",
		value: 90,
	});
	await upsertGoalForUser(userId, { targetWeightKg: 75, targetDate: null });
	await completeGoalAndStartNew(userId, {
		targetWeightKg: 70,
		startWeightKg: 80,
		targetDate: "2026-06-01",
	});
	await updateSettingsForUser(userId, { weightUnit: "LB" });
	await updateHeightForUser(userId, 172);
	const { json } = await collectExportData(userId);
	return backupSchema.parse(JSON.parse(JSON.stringify(json)));
}

/** Reduces an export to what a restore must bring back. */
async function contentOf(userId: string) {
	const { json } = await collectExportData(userId);
	return {
		weights: json.weights.map(({ date, weightKg, note }) => ({
			date,
			weightKg,
			note,
		})),
		measurements: json.measurements.map(({ date, type, value }) => ({
			date,
			type,
			value,
		})),
		goals: json.goals.map(({ id: _id, updatedAt: _updated, ...goal }) => goal),
		unit: json.settings?.weightUnit,
		heightCm: json.settings?.heightCm,
	};
}

describe("restoreBackupForUser", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("brings an export back into an empty account, and only there", async () => {
		const source = await createTestUser({ email: "a@example.com" });
		const target = await createTestUser({ email: "b@example.com" });
		const backup = await exportOf(source.id);
		const before = await contentOf(source.id);

		const result = await restoreBackupForUser(target.id, {
			backup,
			applySettings: true,
		});

		expect(result).toEqual({
			weights: 2,
			measurements: 1,
			goals: 2,
			keptCurrentGoal: false,
			settings: true,
			missingPhotos: [],
		});
		expect(await contentOf(target.id)).toEqual(before);
		expect(await contentOf(source.id)).toEqual(before);
	});

	it("adds nothing when the same backup is restored again", async () => {
		const user = await createTestUser();
		const backup = await exportOf(user.id);
		const before = await contentOf(user.id);

		const result = await restoreBackupForUser(user.id, {
			backup,
			applySettings: false,
		});

		expect(result).toMatchObject({ weights: 0, measurements: 0, goals: 0 });
		expect(result.keptCurrentGoal).toBe(false);
		expect(await contentOf(user.id)).toEqual(before);
	});

	it("keeps existing days, the current goal, and settings", async () => {
		const source = await createTestUser({ email: "a@example.com" });
		const target = await createTestUser({ email: "b@example.com" });
		const backup = await exportOf(source.id);
		await createWeightEntry(target.id, { date: "2026-01-01", weightKg: 60 });
		await upsertGoalForUser(target.id, {
			targetWeightKg: 65,
			targetDate: null,
		});

		const result = await restoreBackupForUser(target.id, {
			backup,
			applySettings: false,
		});

		expect(result).toMatchObject({
			weights: 1,
			goals: 1,
			keptCurrentGoal: true,
			settings: false,
		});
		const content = await contentOf(target.id);
		expect(content.weights[0]).toMatchObject({ weightKg: 60 });
		expect(
			content.goals.filter((goal) => goal.status === "ACTIVE"),
		).toMatchObject([{ targetWeightKg: 65 }]);
		expect(content.unit).not.toBe("LB");
	});

	it("links photos again after their entry was deleted", async () => {
		const user = await createTestUser({ email: "a@example.com" });
		const other = await createTestUser({ email: "b@example.com" });
		await exportOf(user.id);
		const entry = await prisma.weightEntry.findFirstOrThrow({
			where: { userId: user.id, date: new Date("2026-01-01") },
		});
		const photo = await prisma.photo.create({
			data: {
				userId: user.id,
				s3Key: "photos/a",
				takenOn: new Date("2026-01-01"),
				weightEntryId: entry.id,
				contentType: "image/jpeg",
				sizeBytes: 4,
			},
		});
		const { json } = await collectExportData(user.id);
		const backup = backupSchema.parse(json);
		await prisma.weightEntry.delete({ where: { id: entry.id } });

		// The same backup in another account must not touch this photo.
		const moved = await restoreBackupForUser(other.id, {
			backup,
			applySettings: false,
		});
		const otherEntry = await prisma.weightEntry.findFirstOrThrow({
			where: { userId: other.id, date: new Date("2026-01-01") },
		});
		expect(moved.missingPhotos).toEqual([
			{ id: photo.id, weightEntryId: otherEntry.id },
		]);
		expect(
			await prisma.photo.findUniqueOrThrow({ where: { id: photo.id } }),
		).toMatchObject({ weightEntryId: null });

		// Once uploaded, the photo has a new ID but is not asked for again.
		await prisma.photo.create({
			data: {
				userId: other.id,
				s3Key: "photos/b",
				takenOn: photo.takenOn,
				contentType: photo.contentType,
				sizeBytes: photo.sizeBytes,
				createdAt: photo.createdAt,
			},
		});
		expect(
			await restoreBackupForUser(other.id, { backup, applySettings: false }),
		).toMatchObject({ missingPhotos: [] });

		await restoreBackupForUser(user.id, { backup, applySettings: false });
		expect(
			await prisma.photo.findUniqueOrThrow({
				where: { id: photo.id },
				include: { weightEntry: true },
			}),
		).toMatchObject({ weightEntry: { date: new Date("2026-01-01") } });
	});

	it("does not clear the height when the backup has none", async () => {
		const user = await createTestUser();
		const backup = await exportOf(user.id);
		await restoreBackupForUser(user.id, {
			backup: {
				...backup,
				settings: { weightUnit: "KG", heightCm: null },
			},
			applySettings: true,
		});
		expect(await contentOf(user.id)).toMatchObject({
			unit: "KG",
			heightCm: 172,
		});
	});

	it("saves nothing when the entry limit would be exceeded", async () => {
		const user = await createTestUser();
		const backup = await exportOf(user.id);
		await prisma.weightEntry.deleteMany({ where: { userId: user.id } });
		const day = Date.UTC(1950, 0, 1);
		await prisma.weightEntry.createMany({
			data: Array.from({ length: 19_999 }, (_, index) => ({
				userId: user.id,
				date: new Date(day + index * 86_400_000),
				weightKg: 80,
			})),
		});

		await expect(
			restoreBackupForUser(user.id, { backup, applySettings: false }),
		).rejects.toMatchObject({ code: "CONFLICT" });
		expect(await prisma.weightEntry.count({ where: { userId: user.id } })).toBe(
			19_999,
		);
	});
});

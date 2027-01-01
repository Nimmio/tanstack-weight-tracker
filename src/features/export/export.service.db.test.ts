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

import { upsertGoalForUser } from "#/features/goal/server/goal.repo";
import { upsertMeasurement } from "#/features/measurements/server/measurements.repo";
import {
	updateHeightForUser,
	updateLocaleForUser,
	updateSettingsForUser,
	updateTimezoneForUser,
	updateWeeklySummaryForUser,
} from "#/features/settings/server/settings.repo";
import { createWeightEntry } from "#/features/weights/server/weights.repo";
import { createTestUser, resetDatabase } from "#/test/db";
import { collectExportData } from "./export.service";

describe("collectExportData", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("gathers user-owned JSON, weights CSV, and photo metadata only for the caller", async () => {
		const userA = await createTestUser({ email: "a@example.com", name: "Ada" });
		const userB = await createTestUser({ email: "b@example.com", name: "Bob" });
		await updateSettingsForUser(userA.id, { weightUnit: "LB" });
		await updateHeightForUser(userA.id, 172);
		await updateLocaleForUser(userA.id, "de");
		await updateTimezoneForUser(userA.id, "Europe/Berlin");
		await updateWeeklySummaryForUser(userA.id, true);
		await upsertGoalForUser(userA.id, {
			targetWeightKg: 70,
			startWeightKg: 80,
			targetDate: "2026-06-01",
		});
		await createWeightEntry(userA.id, {
			date: "2026-01-02",
			weightKg: 72.4,
			note: "Morning",
		});
		await createWeightEntry(userA.id, {
			date: "2026-01-01",
			weightKg: 73,
		});
		await upsertMeasurement(userA.id, {
			date: "2026-01-01",
			type: "WAIST",
			value: 80,
		});
		const photoA = await prisma.photo.create({
			data: {
				userId: userA.id,
				s3Key: "users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
				thumbKey:
					"users/user-a/photos/11111111-1111-4111-8111-111111111111.thumb.webp",
				takenOn: new Date("2026-01-01T00:00:00.000Z"),
				contentType: "image/jpeg",
				sizeBytes: 1234,
			},
		});
		await prisma.photo.create({
			data: {
				userId: userB.id,
				s3Key: "users/user-b/photos/22222222-2222-4222-8222-222222222222.jpg",
				takenOn: new Date("2026-01-01T00:00:00.000Z"),
				contentType: "image/jpeg",
				sizeBytes: 9999,
			},
		});
		await createWeightEntry(userB.id, {
			date: "2026-01-01",
			weightKg: 90,
			note: "Bob only",
		});

		const data = await collectExportData(userA.id);

		expect(data.json.user).toMatchObject({
			id: userA.id,
			name: "Ada",
			email: "a@example.com",
		});
		expect(data.json.settings).toMatchObject({
			weightUnit: "LB",
			heightCm: 172,
			locale: "de",
			timezone: "Europe/Berlin",
			weeklySummary: true,
			showMeasurements: false,
			showBmi: true,
			showStreak: true,
			showWeekSummary: true,
		});
		expect(data.json.goal).toMatchObject({
			targetWeightKg: 70,
			startWeightKg: 80,
			targetDate: "2026-06-01",
		});
		expect(data.json.weights.map((entry) => entry.date)).toEqual([
			"2026-01-01",
			"2026-01-02",
		]);
		expect(data.json.weights).toHaveLength(2);
		expect(data.json.measurements).toEqual([
			expect.objectContaining({
				date: "2026-01-01",
				type: "WAIST",
				value: 80,
			}),
		]);
		expect(data.json.photos).toEqual([
			{
				id: photoA.id,
				takenOn: "2026-01-01",
				weightEntryId: null,
				angle: null,
				note: null,
				contentType: "image/jpeg",
				sizeBytes: 1234,
				createdAt: photoA.createdAt.toISOString(),
				file: `photos/2026-01-01-${photoA.id}.jpg`,
			},
		]);
		expect(JSON.stringify(data.json)).not.toContain("Bob only");
		expect(JSON.stringify(data.json)).not.toContain("user-b");
		expect(data.photos.map((photo) => photo.s3Key)).toEqual([photoA.s3Key]);
		// Thumbnails are derived data and must not appear in the export.
		expect(JSON.stringify(data)).not.toContain("thumb");
		expect(data.totalPhotoBytes).toBe(1234);
		expect(data.csv).toBe(
			'"date","weight (kg)","note"\n"2026-01-01","73",""\n"2026-01-02","72.4","Morning"',
		);
	});
});

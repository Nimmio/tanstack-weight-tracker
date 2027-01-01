import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	listMeasurementsForUser,
	removeMeasurement,
	upsertMeasurement,
} from "./measurements.repo";

describe("measurements repository", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("saves, updates by date and type, and lists measurements", async () => {
		const user = await createTestUser();

		await upsertMeasurement(user.id, {
			date: "2026-01-02",
			type: "WAIST",
			value: 81,
		});
		await upsertMeasurement(user.id, {
			date: "2026-01-01",
			type: "BODY_FAT",
			value: 22.5,
		});
		await upsertMeasurement(user.id, {
			date: "2026-01-02",
			type: "WAIST",
			value: 79.5,
		});

		const list = await listMeasurementsForUser(user.id);
		expect(list).toHaveLength(2);
		expect(list[0]).toMatchObject({
			date: "2026-01-01",
			type: "BODY_FAT",
			value: 22.5,
		});
		expect(list[1]).toMatchObject({
			date: "2026-01-02",
			type: "WAIST",
			value: 79.5,
		});
	});

	it("keeps measurements isolated between users", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		const created = await upsertMeasurement(userA.id, {
			date: "2026-01-01",
			type: "WAIST",
			value: 80,
		});

		expect(await removeMeasurement(userB.id, created.id)).toBe(false);
		expect(await listMeasurementsForUser(userB.id)).toHaveLength(0);
		expect(await listMeasurementsForUser(userA.id)).toHaveLength(1);
		expect(await removeMeasurement(userA.id, created.id)).toBe(true);
		expect(await listMeasurementsForUser(userA.id)).toHaveLength(0);
	});
});

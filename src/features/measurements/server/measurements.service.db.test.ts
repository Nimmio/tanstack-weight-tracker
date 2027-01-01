import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	listMeasurements,
	removeMeasurementForUser,
	saveMeasurementForUser,
} from "./measurements.service";

describe("measurements service", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("saves, lists, and removes only the caller's measurements", async () => {
		const userA = await createTestUser({ id: "user-a" });
		const userB = await createTestUser({ id: "user-b" });

		const saved = await saveMeasurementForUser(userA.id, {
			date: "2026-01-02",
			type: "WAIST",
			value: 81,
		});
		expect(saved).toMatchObject({
			date: "2026-01-02",
			type: "WAIST",
			value: 81,
		});

		const updated = await saveMeasurementForUser(userA.id, {
			date: "2026-01-02",
			type: "WAIST",
			value: 80,
		});
		expect(updated.id).toBe(saved.id);
		expect(updated.value).toBe(80);

		expect(await listMeasurements(userA.id)).toHaveLength(1);
		expect(await listMeasurements(userB.id)).toHaveLength(0);
		expect(await removeMeasurementForUser(userB.id, saved.id)).toBe(false);
		expect(await listMeasurements(userA.id)).toHaveLength(1);
		expect(await removeMeasurementForUser(userA.id, saved.id)).toBe(true);
		expect(await listMeasurements(userA.id)).toHaveLength(0);
	});
});

import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	findSettings,
	getOrCreateSettings,
	updateHeightForUser,
	updateSettingsForUser,
} from "./settings.repo";

describe("settings repository", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("creates default settings lazily", async () => {
		const user = await createTestUser();

		expect(await findSettings(user.id)).toBeNull();
		const settings = await getOrCreateSettings(user.id);

		expect(settings.userId).toBe(user.id);
		expect(settings.weightUnit).toBe("KG");
	});

	it("updates the user's unit", async () => {
		const user = await createTestUser();

		await updateSettingsForUser(user.id, { weightUnit: "LB" });

		expect((await getOrCreateSettings(user.id)).weightUnit).toBe("LB");
	});

	it("stores, updates, and clears optional height", async () => {
		const user = await createTestUser();

		expect((await getOrCreateSettings(user.id)).heightCm).toBeNull();
		expect((await updateHeightForUser(user.id, 175.5)).heightCm).toBe(175.5);
		expect((await updateHeightForUser(user.id, 180)).heightCm).toBe(180);
		expect((await updateHeightForUser(user.id, null)).heightCm).toBeNull();
	});

	it("keeps users isolated", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });

		await updateSettingsForUser(userA.id, { weightUnit: "LB" });
		const settingsA = await getOrCreateSettings(userA.id);
		const settingsB = await getOrCreateSettings(userB.id);

		expect(settingsA.weightUnit).toBe("LB");
		expect(settingsB.weightUnit).toBe("KG");

		await updateSettingsForUser(userB.id, { weightUnit: "KG" });
		expect((await getOrCreateSettings(userA.id)).weightUnit).toBe("LB");
	});
});

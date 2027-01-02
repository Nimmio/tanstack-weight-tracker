import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	findSettings,
	getOrCreateSettings,
	initializeSettingsLocale,
	updateHeightForUser,
	updateLocaleForUser,
	updateSectionsForUser,
	updateSettingsForUser,
	updateTimezoneForUser,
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

	it("stores the user's locale, defaulting to English", async () => {
		const user = await createTestUser();

		expect((await getOrCreateSettings(user.id)).locale).toBe("en");
		await updateLocaleForUser(user.id, "de");
		expect((await getOrCreateSettings(user.id)).locale).toBe("de");

		const other = await createTestUser({ email: "other@example.com" });
		expect((await initializeSettingsLocale(other.id, "de")).locale).toBe("de");
		expect((await getOrCreateSettings(other.id)).locale).toBe("de");
	});

	it("stores and updates the user's timezone, defaulting to null", async () => {
		const user = await createTestUser();

		expect((await getOrCreateSettings(user.id)).timezone).toBeNull();
		expect(
			(await updateTimezoneForUser(user.id, "Europe/Berlin")).timezone,
		).toBe("Europe/Berlin");
		expect((await getOrCreateSettings(user.id)).timezone).toBe("Europe/Berlin");

		const other = await createTestUser({ email: "tz@example.com" });
		expect(
			(await updateTimezoneForUser(other.id, "Pacific/Auckland")).timezone,
		).toBe("Pacific/Auckland");
		expect((await getOrCreateSettings(user.id)).timezone).toBe("Europe/Berlin");
	});

	it("initializes signup locale without overwriting existing settings", async () => {
		const user = await createTestUser();
		await updateLocaleForUser(user.id, "en");

		const settings = await initializeSettingsLocale(user.id, "de");

		expect(settings.locale).toBe("en");
	});

	it("stores, updates, and clears optional height", async () => {
		const user = await createTestUser();

		expect((await getOrCreateSettings(user.id)).heightCm).toBeNull();
		expect((await updateHeightForUser(user.id, 175.5)).heightCm).toBe(175.5);
		expect((await updateHeightForUser(user.id, 180)).heightCm).toBe(180);
		expect((await updateHeightForUser(user.id, null)).heightCm).toBeNull();
	});

	it("changes only the given sections and only for that user", async () => {
		const user = await createTestUser({ email: "a@example.com" });
		const other = await createTestUser({ email: "b@example.com" });
		const defaults = {
			showMeasurements: false,
			showBmi: true,
			showStreak: true,
			showWeekSummary: true,
		};
		expect(await getOrCreateSettings(other.id)).toMatchObject(defaults);

		// The first save creates the row, the second one updates it.
		await updateSectionsForUser(user.id, { showBmi: false });
		const saved = await updateSectionsForUser(user.id, {
			showMeasurements: true,
		});

		expect(saved).toMatchObject({
			...defaults,
			showBmi: false,
			showMeasurements: true,
		});
		expect(await getOrCreateSettings(other.id)).toMatchObject(defaults);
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

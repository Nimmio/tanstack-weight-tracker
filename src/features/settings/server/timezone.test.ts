// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestUser, resetDatabase } from "#/test/db";
import { findSettings } from "./settings.repo";
import { persistTimezoneBestEffort } from "./timezone";

const mocks = vi.hoisted(() => ({
	logError: vi.fn(),
}));

vi.mock("#/lib/logging", () => ({
	logError: mocks.logError,
}));

describe("persistTimezoneBestEffort", () => {
	beforeEach(async () => {
		await resetDatabase();
		mocks.logError.mockReset();
	});

	it("stores the timezone and creates settings on first save", async () => {
		const user = await createTestUser();

		await persistTimezoneBestEffort(user.id, "Europe/Berlin");

		expect((await findSettings(user.id))?.timezone).toBe("Europe/Berlin");
	});

	it("ignores missing timezones without touching settings", async () => {
		const user = await createTestUser();

		await persistTimezoneBestEffort(user.id, undefined);
		await persistTimezoneBestEffort(user.id, null);
		await persistTimezoneBestEffort(user.id, "");

		expect(await findSettings(user.id)).toBeNull();
	});
});

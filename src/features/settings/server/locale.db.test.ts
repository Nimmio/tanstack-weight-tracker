// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestUser, resetDatabase } from "#/test/db";

const mocks = vi.hoisted(() => ({
	headers: new Headers(),
}));

vi.mock("#/env", () => ({ env: {} }));
vi.mock("@tanstack/react-start/server", () => ({
	getRequestHeaders: () => mocks.headers,
}));

import { persistLocaleFromRequest } from "./locale";
import {
	findSettings,
	updateLocaleForUser,
	updateWeeklySummaryForUser,
} from "./settings.repo";

describe("persistLocaleFromRequest", () => {
	beforeEach(async () => {
		await resetDatabase();
		mocks.headers = new Headers();
	});

	it("does not overwrite an explicit locale with Accept-Language", async () => {
		const user = await createTestUser();
		await updateLocaleForUser(user.id, "en");
		mocks.headers = new Headers({ "accept-language": "de-DE,de;q=0.9" });

		await persistLocaleFromRequest(user.id);

		expect((await findSettings(user.id))?.locale).toBe("en");
	});

	it("initializes the locale only when no settings row exists yet", async () => {
		const user = await createTestUser();
		mocks.headers = new Headers({ "accept-language": "de-DE,de;q=0.9" });

		await persistLocaleFromRequest(user.id);

		expect((await findSettings(user.id))?.locale).toBe("de");
	});

	it("does not replace an existing default row without a locale cookie", async () => {
		const user = await createTestUser();
		await updateWeeklySummaryForUser(user.id, true);
		mocks.headers = new Headers({ "accept-language": "de-DE,de;q=0.9" });

		await persistLocaleFromRequest(user.id);

		expect((await findSettings(user.id))?.locale).toBe("en");
	});

	it("updates the stored locale when the Paraglide cookie is present", async () => {
		const user = await createTestUser();
		await updateLocaleForUser(user.id, "en");
		mocks.headers = new Headers({
			cookie: "theme=dark; PARAGLIDE_LOCALE=de",
			"accept-language": "en-GB",
		});

		await persistLocaleFromRequest(user.id);

		expect((await findSettings(user.id))?.locale).toBe("de");
	});

	it("ignores an unsupported locale cookie and keeps the saved locale", async () => {
		const user = await createTestUser();
		await updateLocaleForUser(user.id, "en");
		mocks.headers = new Headers({
			cookie: "PARAGLIDE_LOCALE=fr",
			"accept-language": "de-DE",
		});

		await persistLocaleFromRequest(user.id);

		expect((await findSettings(user.id))?.locale).toBe("en");
	});
});

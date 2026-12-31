// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("#/env", () => ({
	env: { BETTER_AUTH_URL: "https://tracker.example" },
}));
vi.mock("#/db", () => ({ prisma: {} }));

import { buildWeeklySummaryText } from "./summary.service";

const summary = {
	weekStart: "2026-01-05",
	weekEnd: "2026-01-11",
	startWeightKg: 80,
	endWeightKg: 76,
	changeKg: -4,
	averageKg: 78,
	entriesLogged: 1234,
	streak: 2,
	goalProgress: 40,
};

describe("buildWeeklySummaryText", () => {
	it("formats weights and counts for the requested locale", () => {
		const english = buildWeeklySummaryText(
			summary,
			"KG",
			"https://tracker.example/unsub",
			"en",
		);
		expect(english).toContain("Start: 80.0 kg");
		expect(english).toContain("Entries logged: 1,234");
		expect(english).toContain("Goal progress: 40%");

		const german = buildWeeklySummaryText(
			summary,
			"KG",
			"https://tracker.example/unsub",
			"de",
		);
		expect(german).toContain("Start: 80,0 kg");
		expect(german).toContain("Entries logged: 1.234");
		expect(german).toContain("Goal progress: 40%");
	});

	it("keeps the pound symbol and unsubscribe link", () => {
		const text = buildWeeklySummaryText(
			summary,
			"LB",
			"https://tracker.example/unsub",
		);
		expect(text).toContain("176.4 lb");
		expect(text).toContain("Unsubscribe: https://tracker.example/unsub");
	});
});

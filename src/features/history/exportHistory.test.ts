import { describe, expect, it, vi } from "vitest";
import { loadFilteredHistory, sortHistoryEntries } from "./exportHistory";

const makeEntry = (id: string, date: string) => ({
	id,
	date,
	weightKg: 70,
	note: null,
	createdAt: `${date}T00:00:00.000Z`,
	updatedAt: `${date}T00:00:00.000Z`,
});

describe("sortHistoryEntries", () => {
	const entries = [
		makeEntry("a", "2026-01-02"),
		makeEntry("b", "2026-02-01"),
		makeEntry("c", "2026-01-20"),
	];

	it("sorts newest first", () => {
		expect(sortHistoryEntries(entries, true).map((entry) => entry.id)).toEqual([
			"b",
			"c",
			"a",
		]);
	});

	it("sorts oldest first", () => {
		expect(sortHistoryEntries(entries, false).map((entry) => entry.id)).toEqual(
			["a", "c", "b"],
		);
	});
});

describe("loadFilteredHistory", () => {
	it("fetches the full history, not only loaded pages, and applies the filter", async () => {
		const fetchAll = vi
			.fn()
			.mockResolvedValue([
				makeEntry("jan-2", "2026-01-20"),
				makeEntry("feb-1", "2026-02-01"),
				makeEntry("jan-1", "2026-01-02"),
			]);

		const result = await loadFilteredHistory(fetchAll, "2026-01", true);

		expect(fetchAll).toHaveBeenCalledOnce();
		expect(result.map((entry) => entry.id)).toEqual(["jan-2", "jan-1"]);
	});
});

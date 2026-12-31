import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { m } from "#/paraglide/messages";
import { overwriteGetLocale } from "#/paraglide/runtime";

type ComplexMessage = {
	match?: Record<string, unknown>;
};

/**
 * Loads a message catalog from the repository root.
 *
 * @param locale - The catalog folder name.
 * @returns Parsed message entries.
 */
function load(locale: string): Record<string, unknown> {
	return JSON.parse(
		readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8"),
	);
}

/**
 * Collects every string leaf in nested match patterns.
 *
 * @param value - A match pattern or nested match object.
 * @returns All translation strings found.
 */
function collectStrings(value: unknown): string[] {
	if (typeof value === "string") return [value];
	if (Array.isArray(value)) return value.flatMap(collectStrings);
	if (typeof value === "object" && value !== null) {
		return Object.values(value).flatMap(collectStrings);
	}
	return [];
}

/**
 * Extracts translation patterns from plain strings and complex plural messages.
 *
 * @param value - A raw catalog entry.
 * @returns The translation strings for the entry.
 */
function patterns(value: unknown): string[] {
	if (typeof value === "string") return [value];
	if (!Array.isArray(value)) return [];
	return value.flatMap((entry) => {
		if (typeof entry !== "object" || entry === null) return [];
		const match = (entry as ComplexMessage).match;
		return match ? collectStrings(match) : [];
	});
}

describe("message catalogs", () => {
	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it("have the same keys in English and German", () => {
		const en = Object.keys(load("en")).filter((key) => key !== "$schema");
		const de = Object.keys(load("de")).filter((key) => key !== "$schema");

		expect([...de].sort()).toEqual([...en].sort());
	});

	it("have no empty translations", () => {
		for (const locale of ["en", "de"]) {
			const catalog = load(locale);
			for (const [key, value] of Object.entries(catalog)) {
				if (key === "$schema") {
					continue;
				}
				const texts = patterns(value);
				expect(texts.length, `${locale}.${key}`).toBeGreaterThan(0);
				for (const text of texts) {
					expect(text.trim(), `${locale}.${key}`).not.toBe("");
				}
			}
		}
	});

	it("pluralizes count messages in English and German", () => {
		overwriteGetLocale(() => "en");
		expect(m.streak_days({ count: 1 })).toBe("1 day");
		expect(m.streak_days({ count: 2 })).toBe("2 days");
		expect(m.week_summary_entries({ count: 1 })).toBe("1 entry");
		expect(m.week_summary_entries({ count: 2 })).toBe("2 entries");
		expect(m.days_left({ count: 1 })).toBe("1 day left");
		expect(m.days_left({ count: 2 })).toBe("2 days left");
		expect(m.import_confirm({ count: 1 })).toBe("Import 1 entry");
		expect(m.import_confirm({ count: 2 })).toBe("Import 2 entries");

		overwriteGetLocale(() => "de");
		expect(m.streak_days({ count: 1 })).toBe("1 Tag");
		expect(m.streak_days({ count: 2 })).toBe("2 Tage");
		expect(m.week_summary_entries({ count: 1 })).toBe("1 Eintrag");
		expect(m.week_summary_entries({ count: 2 })).toBe("2 Einträge");
		expect(m.days_left({ count: 1 })).toBe("Noch 1 Tag");
		expect(m.days_left({ count: 2 })).toBe("Noch 2 Tage");
		expect(m.import_confirm({ count: 1 })).toBe("1 Eintrag importieren");
		expect(m.import_confirm({ count: 2 })).toBe("2 Einträge importieren");
	});
});

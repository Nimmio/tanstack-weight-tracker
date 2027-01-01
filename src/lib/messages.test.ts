import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { m } from "#/paraglide/messages";
import { overwriteGetLocale } from "#/paraglide/runtime";

type ComplexMessage = {
	match?: Record<string, unknown>;
};

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx"]);
const EXCLUDED_DIRS = new Set(["paraglide", "generated"]);
/**
 * Keys that are only referenced dynamically (for example built from a
 * variable) and would otherwise be reported as unused by the static scan.
 */
const DYNAMIC_MESSAGE_KEYS = new Set<string>([
	// Resolved from string keys in src/lib/unsubscribe-handler.ts.
	"unsubscribe_invalid",
	"unsubscribe_confirm_button",
	"unsubscribe_reminders_confirm_title",
	"unsubscribe_reminders_confirm_body",
	"unsubscribe_reminders_done",
	"unsubscribe_summary_confirm_title",
	"unsubscribe_summary_confirm_body",
	"unsubscribe_summary_done",
]);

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

/**
 * Lists all TypeScript sources under a directory, skipping generated bundles.
 *
 * @param dir - Directory to walk.
 * @returns Absolute file paths.
 */
function listSourceFiles(dir: string): string[] {
	const files: string[] = [];
	for (const name of readdirSync(dir)) {
		const fullPath = join(dir, name);
		const stats = statSync(fullPath);
		if (stats.isDirectory()) {
			if (EXCLUDED_DIRS.has(name)) continue;
			files.push(...listSourceFiles(fullPath));
			continue;
		}
		const extension = name.slice(name.lastIndexOf("."));
		if (SOURCE_EXTENSIONS.has(extension)) {
			files.push(fullPath);
		}
	}
	return files;
}

/**
 * Collects every message key referenced from source files, including direct
 * property accesses and string-literal index accesses.
 *
 * @param files - Source files to scan.
 * @returns The set of referenced keys.
 */
function collectUsedKeys(files: string[]): Set<string> {
	const used = new Set<string>();
	const direct = /\bm\.([A-Za-z0-9_]+)/g;
	const indexed = /\bm\[\s*["']([A-Za-z0-9_]+)["']\s*\]/g;
	for (const file of files) {
		const content = readFileSync(file, "utf8");
		for (const pattern of [direct, indexed]) {
			for (const match of content.matchAll(pattern)) {
				if (match[1]) used.add(match[1]);
			}
		}
	}
	return used;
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

	it("reports message keys that are not used in src", () => {
		const keys = Object.keys(load("en")).filter((key) => key !== "$schema");
		const files = listSourceFiles(join(process.cwd(), "src")).filter(
			(file) =>
				!relative(join(process.cwd(), "src"), file)
					.split("/")
					.some((part) => EXCLUDED_DIRS.has(part)),
		);
		const used = collectUsedKeys(files);
		const unused = keys.filter(
			(key) => !used.has(key) && !DYNAMIC_MESSAGE_KEYS.has(key),
		);

		expect(unused).toEqual([]);
	});
});

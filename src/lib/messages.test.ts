import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Loads a message catalog from the repository root.
 *
 * @param locale - The catalog folder name.
 * @returns Parsed message keys.
 */
function load(locale: string): Record<string, string> {
	return JSON.parse(
		readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8"),
	);
}

describe("message catalogs", () => {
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
				expect(value.trim(), `${locale}.${key}`).not.toBe("");
			}
		}
	});
});

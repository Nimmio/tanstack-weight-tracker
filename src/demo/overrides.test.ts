import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const srcDir = join(process.cwd(), "src");
const overridesDir = join(srcDir, "demo/overrides");

/** Overrides as loaders, keyed by their path. */
const overrides = import.meta.glob<Record<string, unknown>>(
	"./overrides/**/*.{ts,tsx}",
);

/**
 * Finds every file that defines server functions.
 *
 * @returns Paths below `src` with the names of the server functions.
 */
function findServerFns(): Array<{ path: string; names: string[] }> {
	return readdirSync(srcDir, { recursive: true, encoding: "utf8" })
		.filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
		.filter((path) => !/^(demo|paraglide|generated)\//.test(path))
		.map((path) => ({
			path,
			names: [
				...readFileSync(join(srcDir, path), "utf8").matchAll(
					/export const (\w+)\s*=\s*createServerFn\(/g,
				),
			].map((match) => match[1]),
		}))
		.filter(({ names }) => names.length > 0);
}

describe("demo overrides", () => {
	const serverFns = findServerFns();

	it("finds the server functions of the app", () => {
		expect(serverFns.flatMap(({ names }) => names).length).toBeGreaterThan(30);
	});

	it.each(serverFns)(
		"$path has a demo counterpart for every server function",
		async ({ path, names }) => {
			const load = overrides[`./overrides/${path}`];
			expect(load, `src/demo/overrides/${path} is missing`).toBeDefined();
			const override = await load();
			for (const name of names) {
				expect(override[name], `${name} is missing`).toBeTypeOf("function");
			}
		},
	);

	it("only replaces files that exist", () => {
		const unused = readdirSync(overridesDir, {
			recursive: true,
			encoding: "utf8",
		}).filter((path) => !existsSync(join(srcDir, path)));
		expect(unused).toEqual([]);
	});
});

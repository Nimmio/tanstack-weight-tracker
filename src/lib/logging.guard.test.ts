import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const EXCLUDED_DIRS = new Set(["generated", "paraglide"]);

/**
 * Files that intentionally call `console.error` outside the shared error
 * logger. Each entry is a fixed, already-sanitized message rather than a
 * caught value, or a client-side hook outside the server logging path.
 */
const ALLOWED_CONSOLE_ERROR = new Set([
	"src/lib/logging.ts",
	// Fixed, already-sanitized messages (never an arbitrary error object).
	"src/lib/email.ts",
	"src/lib/auth.ts",
	"src/features/auth/server/account.service.ts",
	// Client-side service worker registration hook outside the server logger.
	"src/hooks/use-service-worker.ts",
]);

/**
 * Lists production TypeScript sources under a directory, skipping generated
 * bundles and test files.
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
		if (name.endsWith(".ts") && !name.endsWith(".test.ts")) {
			files.push(fullPath);
		}
	}
	return files;
}

describe("logging guard", () => {
	it("keeps direct console.error calls to logging.ts and documented exceptions", () => {
		const offenders = listSourceFiles(join(process.cwd(), "src"))
			.filter((file) => {
				const relativePath = relative(process.cwd(), file).replaceAll(
					"\\",
					"/",
				);
				return !ALLOWED_CONSOLE_ERROR.has(relativePath);
			})
			.filter((file) =>
				/\bconsole\.error\s*\(/.test(readFileSync(file, "utf8")),
			)
			.map((file) => relative(process.cwd(), file).replaceAll("\\", "/"));

		expect(offenders).toEqual([]);
	});
});

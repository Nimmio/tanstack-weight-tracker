import { execFileSync } from "node:child_process";
import { loadEnv } from "vite";

/**
 * Prepares the test database once per Vitest run: generates the Prisma client
 * and pushes the current schema to the test database.
 *
 * @returns Nothing.
 */
export default function globalSetup() {
	const loadedEnv = loadEnv("test", process.cwd(), "");
	const databaseUrl =
		process.env.TEST_DATABASE_URL ?? loadedEnv.TEST_DATABASE_URL;

	if (!databaseUrl) {
		throw new Error(
			"TEST_DATABASE_URL is required. Copy .env.example to .env.local and run npm run infra:up.",
		);
	}

	const env = { ...process.env, DATABASE_URL: databaseUrl };

	execFileSync("npx", ["prisma", "generate"], { env, stdio: "inherit" });
	execFileSync("npx", ["prisma", "db", "push"], {
		env,
		stdio: "inherit",
	});
}

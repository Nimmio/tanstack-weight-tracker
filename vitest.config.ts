import { fileURLToPath } from "node:url";
import viteReact from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

const loadedEnv = loadEnv("test", process.cwd(), "");
const testDatabaseUrl =
	process.env.TEST_DATABASE_URL ??
	loadedEnv.TEST_DATABASE_URL ??
	"postgresql://postgres:postgres@localhost:5433/weight_tracker_test";

const alias = {
	"#": fileURLToPath(new URL("./src", import.meta.url)),
};

/**
 * Never listens. Unit tests get this URL so an accidental database access
 * fails immediately instead of racing the serial database project.
 */
const unreachableDatabaseUrl = "postgresql://unit:unit@127.0.0.1:1/unit";

const exclude = ["node_modules", "dist", ".output", "e2e/**"];

/**
 * Vitest configuration with two projects:
 *
 * - `unit`: component and pure logic tests; files run in parallel.
 * - `db`: `*.db.test.ts` integration tests that share one test database, so
 *   files run one at a time after a global setup that pushes the schema.
 */
export default defineConfig({
	test: {
		projects: [
			{
				resolve: { alias },
				plugins: [viteReact()],
				test: {
					name: "unit",
					environment: "jsdom",
					env: { DATABASE_URL: unreachableDatabaseUrl },
					setupFiles: ["./src/test/setup.ts"],
					include: ["src/**/*.test.{ts,tsx}"],
					exclude: [...exclude, "src/**/*.db.test.ts"],
					maxWorkers: "60%",
					testTimeout: 15000,
					hookTimeout: 30000,
					sequence: { groupOrder: 1 },
				},
			},
			{
				resolve: { alias },
				test: {
					name: "db",
					environment: "node",
					env: { DATABASE_URL: testDatabaseUrl },
					setupFiles: ["./src/test/setup.ts"],
					globalSetup: ["./src/test/global-setup.ts"],
					include: ["src/**/*.db.test.ts"],
					exclude,
					fileParallelism: false,
					testTimeout: 15000,
					hookTimeout: 30000,
					sequence: { groupOrder: 2 },
				},
			},
		],
	},
});

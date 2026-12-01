import { fileURLToPath } from "node:url";
import viteReact from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

const loadedEnv = loadEnv("test", process.cwd(), "");
const testDatabaseUrl =
	process.env.TEST_DATABASE_URL ??
	loadedEnv.TEST_DATABASE_URL ??
	"postgresql://postgres:postgres@localhost:5433/weight_tracker_test";

/**
 * Vitest configuration for unit, component, and integration tests.
 *
 * Uses jsdom for component tests and a global setup that prepares the test
 * database before the run.
 */
export default defineConfig({
	resolve: {
		alias: {
			"#": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
	plugins: [viteReact()],
	test: {
		environment: "jsdom",
		globals: false,
		env: {
			DATABASE_URL: testDatabaseUrl,
		},
		setupFiles: ["./src/test/setup.ts"],
		globalSetup: ["./src/test/global-setup.ts"],
		include: ["src/**/*.test.{ts,tsx}", "e2e/**/*.test.{ts,tsx}"],
		exclude: ["node_modules", "dist", ".output", "e2e/**"],
		fileParallelism: false,
		testTimeout: 15000,
		hookTimeout: 30000,
	},
});

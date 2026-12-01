import { fileURLToPath } from "node:url";
import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";
import viteReact from "@vitejs/plugin-react";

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
	// @ts-expect-error Vite plugin types are incompatible between vite versions.
	plugins: [tsconfigPaths(), viteReact()],
	test: {
		environment: "jsdom",
		globals: false,
		setupFiles: ["./src/test/setup.ts"],
		globalSetup: ["./src/test/global-setup.ts"],
		include: ["src/**/*.test.{ts,tsx}", "e2e/**/*.test.{ts,tsx}"],
		exclude: ["node_modules", "dist", ".output", "e2e/**"],
		testTimeout: 15000,
		hookTimeout: 30000,
	},
});

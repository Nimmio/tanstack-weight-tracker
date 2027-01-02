import { defineConfig, devices } from "@playwright/test";

const port = process.env.DEMO_PORT ?? "3101";
// The same kind of sub path as on GitHub Pages.
const basePath = "/tanstack-weight-tracker/";
const baseURL = `http://127.0.0.1:${port}${basePath}`;

/** Smoke test of the built demo. Run `npm run build:demo` first. */
export default defineConfig({
	testDir: "./e2e-demo",
	outputDir: "./test-results/demo",
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 2 : 0,
	reporter: process.env.CI ? "github" : "list",
	use: { baseURL, trace: "on-first-retry" },
	projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
	webServer: {
		command: `npx tsx e2e-demo/static-server.ts ${port} ${basePath}`,
		url: baseURL,
		reuseExistingServer: false,
	},
});

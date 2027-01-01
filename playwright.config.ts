import { defineConfig, devices } from "@playwright/test";
import { loadEnv } from "vite";

const loadedEnv = loadEnv("development", process.cwd(), "");
process.env.DATABASE_URL ??= loadedEnv.DATABASE_URL;

// Set E2E_PORT when another app already occupies port 3000.
const port = process.env.E2E_PORT ?? "3000";
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
	testDir: "./e2e",
	fullyParallel: false,
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 2 : 0,
	// Every test signs up its own account, so spec files can run side by side.
	workers: process.env.CI ? 2 : 3,
	// The dev server compiles routes on first use, which is slow on cold starts.
	timeout: 60_000,
	reporter: process.env.CI ? "github" : "list",
	use: {
		baseURL,
		trace: "on-first-retry",
	},
	projects: [
		{
			name: "chromium",
			use: { ...devices["Desktop Chrome"] },
		},
	],
	webServer: {
		command: `npx vite dev --port ${port} --strictPort`,
		env: { BETTER_AUTH_URL: baseURL },
		// The health endpoint only answers 200 for this app, so an unrelated server
		// on the same port is never mistaken for it.
		url: `${baseURL}/api/healthz`,
		reuseExistingServer: !process.env.CI,
		timeout: 120_000,
	},
});

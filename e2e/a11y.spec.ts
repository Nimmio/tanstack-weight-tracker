import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { signUp } from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/**
 * Runs an axe accessibility scan on the current page.
 *
 * @param page - The Playwright page.
 * @returns The scan results.
 */
function scan(page: Page) {
	return new AxeBuilder({ page }).withTags(TAGS).analyze();
}

test("login page has no accessibility violations", async ({ page }) => {
	await page.goto("/login");
	await page.waitForLoadState("networkidle");

	const results = await scan(page);
	expect(
		results.violations,
		JSON.stringify(results.violations, null, 2),
	).toEqual([]);
});

test("dashboard has no accessibility violations", async ({ page }) => {
	await signUp(page);
	await page.waitForLoadState("networkidle");

	const results = await scan(page);
	expect(
		results.violations,
		JSON.stringify(results.violations, null, 2),
	).toEqual([]);
});

test("photos page has no accessibility violations", async ({ page }) => {
	await signUp(page);
	await page.goto("/photos");
	await page.waitForLoadState("networkidle");

	const results = await scan(page);
	expect(
		results.violations,
		JSON.stringify(results.violations, null, 2),
	).toEqual([]);
});

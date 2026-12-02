import { expect, type Page } from "@playwright/test";

/** A valid 1x1 PNG used for upload tests. */
export const TINY_PNG = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=",
	"base64",
);

/**
 * Creates a unique email for an e2e account.
 *
 * @param prefix - A readable prefix.
 * @returns A unique email address.
 */
export function uniqueEmail(prefix: string): string {
	return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

/**
 * Signs up through the UI and waits for the dashboard.
 *
 * @param page - The Playwright page.
 * @param options - Optional unit and email.
 */
export async function signUp(
	page: Page,
	options: { email?: string; unit?: "kg" | "lb" } = {},
) {
	const email = options.email ?? uniqueEmail("user");
	await page.goto("/signup");
	// Wait until React has hydrated the form, otherwise Playwright can fill
	// inputs before hydration and the browser performs a native GET submit.
	await page.waitForFunction(
		() => document.documentElement.dataset.hydrated === "true",
	);
	await page.getByLabel("Name").fill("Playwright User");
	await page.getByLabel("Email").fill(email);
	await page
		.getByLabel("Password", { exact: true })
		.fill("correct-horse-battery");
	if (options.unit === "lb") {
		await page.getByRole("radio", { name: "Pounds" }).click();
	}
	await page.getByRole("button", { name: "Create account" }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole("heading", { name: /progress/ })).toBeVisible();
	return email;
}

/**
 * Adds a weight through the header quick-add dialog.
 *
 * @param page - The Playwright page.
 * @param weight - The display-unit value to type.
 * @param unit - "kg" or "lb" for the input label.
 */
export async function addWeight(
	page: Page,
	weight: string,
	unit: "kg" | "lb" = "kg",
) {
	await page.getByRole("button", { name: "Add", exact: true }).click();
	await page.getByRole("menuitem", { name: /Add weight/ }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel(`Weight (${unit})`).fill(weight);
	await dialog.getByRole("button", { name: "Save weight" }).click();
	await expect(page.getByRole("dialog")).toBeHidden();
}

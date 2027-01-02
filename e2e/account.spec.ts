import { expect, test } from "@playwright/test";
import { E2E_PASSWORD, signUp, waitForHydration } from "./helpers";

test("changes the password and signs in with the new one", async ({ page }) => {
	const email = await signUp(page);
	const newPassword = "new-correct-horse-battery";

	await page.goto("/settings");
	await page.waitForFunction(
		() => document.documentElement.dataset.hydrated === "true",
	);
	// Password and sessions sit in closed disclosures.
	await page.locator("summary", { hasText: "Active sessions" }).click();
	await expect(page.getByText("Chrome", { exact: false })).toBeVisible();
	await expect(page.getByText("Current", { exact: true })).toBeVisible();

	await page.locator("summary", { hasText: "Change password" }).click();
	await page.getByLabel("Current password").fill(E2E_PASSWORD);
	await page.getByLabel("New password").fill(newPassword);
	await page.getByLabel("Confirm password").fill(newPassword);
	await page.getByRole("button", { name: "Change password" }).click();
	await expect(page.getByText("Password updated")).toBeVisible();

	await page.context().clearCookies();
	await page.goto("/login");
	await page.waitForFunction(
		() => document.documentElement.dataset.hydrated === "true",
	);
	await page.getByLabel("Email").fill(email);
	await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByRole("alert")).toBeVisible();

	await page.getByLabel("Password", { exact: true }).fill(newPassword);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page).toHaveURL(/\/$/);
});

test("shows the account name when settings are opened directly", async ({
	page,
}) => {
	await signUp(page);

	await page.goto("/settings");
	await waitForHydration(page);
	const name = page.getByLabel("Name", { exact: true });
	await expect(name).toHaveValue("Playwright User");

	await name.fill("Renamed User");
	await name.press("Enter");
	await expect(page.getByText("Saved", { exact: true })).toBeVisible();
	await page.reload();
	await waitForHydration(page);
	await expect(name).toHaveValue("Renamed User");
});

test("deletes the account and blocks the old credentials", async ({ page }) => {
	const email = await signUp(page);

	await page.getByRole("button", { name: "Account menu" }).click();
	await page.getByRole("menuitem", { name: "Settings" }).click();
	await page.getByRole("button", { name: "Delete account" }).click();

	const dialog = page.getByRole("alertdialog");
	await dialog.getByLabel("Confirm your password").fill("wrong-password");
	await dialog.getByRole("button", { name: "Delete account" }).click();
	await expect(dialog.getByRole("alert")).toHaveText("Invalid password");
	await expect(dialog.getByLabel("Confirm your password")).toBeFocused();

	await dialog.getByLabel("Confirm your password").fill(E2E_PASSWORD);
	await dialog.getByRole("button", { name: "Delete account" }).click();

	await expect(page).toHaveURL(/\/login$/);
	// The settings switches also match "Email" until the login page replaces them.
	await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
	await waitForHydration(page);

	await page.getByLabel("Email").fill(email);
	await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByRole("alert")).toBeVisible();
});

test("rejects cross-site server function calls", async ({ request }) => {
	const response = await request.post("/_serverFn/x", {
		headers: { "sec-fetch-site": "cross-site" },
	});
	expect(response.status()).toBe(403);
});

import { expect, test } from "@playwright/test";
import { E2E_PASSWORD, signUp } from "./helpers";

test("deletes the account and blocks the old credentials", async ({ page }) => {
	const email = await signUp(page);

	await page.getByRole("button", { name: "Account menu" }).click();
	await page.getByRole("menuitem", { name: "Settings" }).click();
	await page.getByRole("button", { name: "Delete account" }).click();

	const dialog = page.getByRole("alertdialog");
	await dialog.getByLabel("Confirm your password").fill(E2E_PASSWORD);
	await dialog.getByRole("button", { name: "Delete account" }).click();

	await expect(page).toHaveURL(/\/login$/);

	await page.getByLabel("Email").fill(email);
	await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByRole("alert")).toBeVisible();
});

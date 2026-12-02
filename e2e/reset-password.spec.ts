import { expect, test } from "@playwright/test";
import { E2E_PASSWORD, getResetToken, signUp } from "./helpers";

test("resets the password from the emailed token", async ({ page }) => {
	const email = await signUp(page);
	const newPassword = "new-correct-horse-battery";

	await page.goto("/forgot-password");
	await page.waitForFunction(
		() => document.documentElement.dataset.hydrated === "true",
	);
	await page.getByLabel("Email").fill(email);
	await page.getByRole("button", { name: "Send reset link" }).click();
	await expect(
		page.getByText("If that email exists, we sent a reset link."),
	).toBeVisible();

	const token = await getResetToken(email);
	await page.goto(`/reset-password?token=${token}`);
	await page.waitForFunction(
		() => document.documentElement.dataset.hydrated === "true",
	);
	await page.getByLabel("New password").fill(newPassword);
	await page.getByLabel("Confirm password").fill(newPassword);
	await page.getByRole("button", { name: "Reset password" }).click();
	await expect(
		page.getByText("Your password was reset. You can sign in now."),
	).toBeVisible();

	await page.goto("/login");
	await page.waitForFunction(
		() => document.documentElement.dataset.hydrated === "true",
	);
	await page.getByLabel("Email").fill(email);
	await page.getByLabel("Password", { exact: true }).fill(newPassword);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole("heading", { name: /progress/ })).toBeVisible();

	// The old password is no longer accepted.
	await page.context().clearCookies();
	await page.goto("/login");
	await page.waitForFunction(
		() => document.documentElement.dataset.hydrated === "true",
	);
	await page.getByLabel("Email").fill(email);
	await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByRole("alert")).toBeVisible();
});

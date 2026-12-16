import { expect, test } from "@playwright/test";
import { E2E_PASSWORD, getResetToken, signUp } from "./helpers";

test("forgot-password explains admin recovery when email is not configured", async ({
	page,
}) => {
	await page.goto("/forgot-password");
	await page.waitForFunction(
		() => document.documentElement.dataset.hydrated === "true",
	);

	await expect(
		page.getByText(/Email is not set up on this server/),
	).toBeVisible();
	await expect(page.getByText(/npm run user:reset-link/)).toBeVisible();
	await expect(
		page.getByRole("button", { name: "Send reset link" }),
	).toHaveCount(0);
	await expect(page.getByText(/we sent a reset link/i)).toHaveCount(0);
});

test("resets the password from a reset token", async ({ page }) => {
	const email = await signUp(page);
	const newPassword = "new-correct-horse-battery";

	const resetRequest = await page.evaluate(async (accountEmail) => {
		const response = await fetch("/api/auth/request-password-reset", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				email: accountEmail,
				redirectTo: `${window.location.origin}/reset-password`,
			}),
		});
		return { ok: response.ok, status: response.status };
	}, email);
	expect(resetRequest, JSON.stringify(resetRequest)).toMatchObject({
		ok: true,
	});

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

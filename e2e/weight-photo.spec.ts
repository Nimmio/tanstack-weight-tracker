import { expect, test } from "@playwright/test";
import { signUp, TINY_PNG } from "./helpers";

const photo = { name: "progress.png", mimeType: "image/png", buffer: TINY_PNG };

test("a failed photo stays announced until the retry succeeds", async ({
	page,
}) => {
	await signUp(page);

	// Only the direct upload to the storage uses PUT.
	await page.route("**/*", (route) =>
		route.request().method() === "PUT" ? route.abort() : route.fallback(),
	);

	await page.getByRole("button", { name: "Add", exact: true }).click();
	await page.getByRole("menuitem", { name: /Add weight/ }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel("Weight (kg)").fill("72");
	await dialog.getByRole("button", { name: "Photo", exact: true }).click();
	await page.locator("#weight-photo").setInputFiles(photo);
	await dialog.getByRole("button", { name: "Save weight" }).click();
	await expect(page.getByRole("dialog")).toBeHidden();

	const failure = page.getByText(/Weight saved, but the photo failed/);
	await expect(failure).toBeVisible();
	// Longer than any toast that closes by itself.
	await page.waitForTimeout(8_000);
	await expect(failure).toBeVisible();
	await expect(
		page.getByRole("button", { name: "Close", exact: true }),
	).toBeVisible();

	await page.unrouteAll();
	await page.getByRole("button", { name: "Retry", exact: true }).click();
	await expect(page.getByText("Photo uploaded")).toBeVisible();
	await expect(failure).toBeHidden();

	await page.getByRole("link", { name: "Photos" }).click();
	await expect(page.getByRole("img", { name: /Progress on/ })).toHaveCount(1, {
		timeout: 10_000,
	});
});

import { expect, test } from "@playwright/test";
import { addWeight, signUp, TINY_PNG, waitForHydration } from "./helpers";

test("move an account with the export ZIP", async ({ browser, page }) => {
	await signUp(page);
	await addWeight(page, "82.5");
	await page.getByRole("button", { name: "Set goal" }).first().click();
	await page.getByLabel(/Target weight/).fill("78");
	await page.getByRole("button", { name: "Save goal" }).click();
	await expect(page.getByText("4.5 kg to go")).toBeVisible();

	await page.getByRole("button", { name: "Add", exact: true }).click();
	await page.getByRole("menuitem", { name: /Add photo/ }).click();
	await page.locator("#photo-file").setInputFiles({
		name: "progress.png",
		mimeType: "image/png",
		buffer: TINY_PNG,
	});
	await page.getByRole("button", { name: "Upload" }).click();
	await expect(page.getByRole("dialog")).toBeHidden();

	await page.goto("/settings");
	await waitForHydration(page);
	const download = page.waitForEvent("download");
	await page.getByRole("button", { name: "Download all data" }).click();
	const zip = await (await download).path();

	const context = await browser.newContext();
	const target = await context.newPage();
	await signUp(target);
	await target.goto("/settings");
	await waitForHydration(target);
	await target.getByRole("button", { name: "Choose backup" }).click();
	const dialog = target.getByRole("dialog");
	await dialog.getByLabel("ZIP file").setInputFiles(zip);
	await expect(dialog.getByText("Weights: 1")).toBeVisible();
	await dialog.getByRole("button", { name: "Restore", exact: true }).click();
	await expect(dialog.getByText("Backup restored")).toBeVisible();
	await expect(dialog.getByText("Added photos: 1.")).toBeVisible();
	await dialog.getByRole("button", { name: "Done" }).click();

	await target.goto("/");
	await expect(target.getByText("4.5 kg to go")).toBeVisible();
	await target.goto("/photos");
	const photo = target.getByRole("img", { name: /Progress on/ });
	await expect(photo).toHaveCount(1);
	await expect
		.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
		.toBeGreaterThan(0);

	// The same backup again must not duplicate the photo.
	await target.goto("/settings");
	await waitForHydration(target);
	await target.getByRole("button", { name: "Choose backup" }).click();
	await dialog.getByLabel("ZIP file").setInputFiles(zip);
	await dialog.getByRole("button", { name: "Restore", exact: true }).click();
	await expect(dialog.getByText("Backup restored")).toBeVisible();
	await expect(dialog.getByText(/Added photos/)).toBeHidden();
	await context.close();
});

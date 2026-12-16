import { expect, test } from "@playwright/test";
import { signUp, TINY_PNG } from "./helpers";

const photo = { name: "progress.png", mimeType: "image/png", buffer: TINY_PNG };

test("add a weight with a photo, then a photo only, edit its date, and delete it", async ({
	page,
}) => {
	await signUp(page);

	await page.getByRole("button", { name: "Add", exact: true }).click();
	await page.getByRole("menuitem", { name: /Add weight/ }).click();
	const weightDialog = page.getByRole("dialog");
	await weightDialog.getByLabel("Weight (kg)").fill("72");
	await page.locator("#weight-photo").setInputFiles(photo);
	await weightDialog.getByRole("button", { name: "Save weight" }).click();
	await expect(page.getByRole("dialog")).toBeHidden();
	await expect(page.getByText("Weight added")).toBeVisible();
	await page.getByRole("button", { name: /Open photos from/ }).click();
	await expect(page.getByRole("dialog")).toBeVisible();
	await page.keyboard.press("Escape");

	await page.getByRole("link", { name: "Photos" }).click();
	await expect(page.getByRole("img", { name: /Progress on/ })).toHaveCount(1, {
		timeout: 10_000,
	});

	await page.getByRole("button", { name: "Add", exact: true }).click();
	await page.getByRole("menuitem", { name: /Add photo/ }).click();
	await page.locator("#photo-file").setInputFiles(photo);
	await page.getByRole("button", { name: "Upload" }).click();
	await expect(page.getByRole("dialog")).toBeHidden();
	await expect(page.getByRole("img", { name: /Progress on/ })).toHaveCount(2);

	await page
		.getByRole("button", { name: /Progress on/ })
		.first()
		.click();
	await page.getByRole("button", { name: "Change date" }).click();
	await page.locator("#photo-date").click();
	const now = new Date();
	const targetDay = now.getDate() === 1 ? 2 : 1;
	const targetDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}`;
	await page.locator(`td[data-day="${targetDate}"] button`).click();
	await page.getByRole("button", { name: "Save date" }).click();
	await expect(page.getByText("Photo date updated")).toBeVisible();

	await page.getByRole("button", { name: "Delete photo" }).click();
	await page.getByRole("button", { name: "Delete" }).click();
	await expect(page.getByRole("img", { name: /Progress on/ })).toHaveCount(1);
});

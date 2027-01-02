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
	await weightDialog
		.getByRole("button", { name: "Photo", exact: true })
		.click();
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

	// The grid must show the generated WebP derivative, served by real S3.
	const thumbnail = page.getByRole("img", { name: /Progress on/ });
	await expect(thumbnail).toHaveAttribute("src", /\.thumb\.webp/);
	await expect
		.poll(() => thumbnail.evaluate((img: HTMLImageElement) => img.naturalWidth))
		.toBeGreaterThan(0);

	await page.getByRole("button", { name: "Add", exact: true }).click();
	await page.getByRole("menuitem", { name: /Add photo/ }).click();
	await page.locator("#photo-file").setInputFiles(photo);
	await page.getByRole("button", { name: "Upload", exact: true }).click();
	await expect(page.getByRole("dialog")).toBeHidden();
	await expect(page.getByRole("img", { name: /Progress on/ })).toHaveCount(2);

	await page
		.getByRole("button", { name: /Progress on/ })
		.first()
		.click();
	await page.getByRole("button", { name: "Change date" }).click();
	await page.locator("#photo-date").click();
	// Future days are disabled, so pick yesterday, which can be last month.
	const target = new Date();
	const isFirstOfMonth = target.getDate() === 1;
	target.setDate(target.getDate() - 1);
	if (isFirstOfMonth) {
		await page.getByRole("button", { name: /Previous Month/ }).click();
	}
	const targetDate = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(target.getDate()).padStart(2, "0")}`;
	await page.locator(`td[data-day="${targetDate}"] button`).click();
	await page.getByRole("button", { name: "Save", exact: true }).click();
	await expect(page.getByText("Photo date updated")).toBeVisible();

	await page.getByRole("button", { name: "Delete photo" }).click();
	await page.getByRole("button", { name: "Delete" }).click();
	await expect(page.getByRole("img", { name: /Progress on/ })).toHaveCount(1);
});

test("cancelled uploads do not block the next one", async ({ page }) => {
	await signUp(page);

	// Hold every upload to the storage, which is not served by the app.
	let held = 0;
	await page.route(
		(url) => url.port !== "3000",
		(route) => {
			if (route.request().method() === "PUT") {
				held += 1;
				return;
			}
			return route.fallback();
		},
	);

	await page.getByRole("button", { name: "Add", exact: true }).click();
	await page.getByRole("menuitem", { name: /Add photo/ }).click();
	const dialog = page.getByRole("dialog");
	await page.locator("#photo-file").setInputFiles(photo);

	// Six times, one more than the server allows open uploads.
	for (let attempt = 1; attempt <= 6; attempt++) {
		await dialog.getByRole("button", { name: "Upload", exact: true }).click();
		await expect.poll(() => held).toBe(attempt);
		await dialog
			.getByRole("button", { name: "Cancel upload", exact: true })
			.click();
		await expect(dialog.getByRole("status")).toContainText("Upload cancelled");
	}

	await page.unrouteAll({ behavior: "ignoreErrors" });
	await dialog.getByRole("button", { name: "Upload", exact: true }).click();
	await expect(page.getByRole("dialog")).toBeHidden();
	await page.getByRole("link", { name: "Photos" }).click();
	await expect(page.getByRole("img", { name: /Progress on/ })).toHaveCount(1);
});

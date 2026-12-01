import { expect, test } from "@playwright/test";
import { addWeight, signUp, TINY_PNG } from "./helpers";

test("user B never sees user A's data", async ({ browser, page }) => {
	await signUp(page);
	await addWeight(page, "81");

	await page.getByRole("button", { name: "Add", exact: true }).click();
	await page.getByRole("menuitem", { name: /Add photo/ }).click();
	await page
		.locator("#photo-file")
		.setInputFiles({ name: "a.png", mimeType: "image/png", buffer: TINY_PNG });
	await page.getByRole("button", { name: "Upload" }).click();
	await expect(page.getByRole("dialog")).toBeHidden();

	const contextB = await browser.newContext();
	const pageB = await contextB.newPage();
	await signUp(pageB);

	await expect(pageB.getByText("No entries yet")).toBeVisible();
	await pageB.getByRole("link", { name: "Photos" }).click();
	await expect(pageB.getByText("No photos yet")).toBeVisible();
	await expect(pageB.getByRole("img", { name: /Progress on/ })).toHaveCount(0);

	// Direct navigation to the gallery does not reveal another user's rows either.
	await pageB.goto("/photos");
	await expect(pageB.getByText("No photos yet")).toBeVisible();

	await contextB.close();
});

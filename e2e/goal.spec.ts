import { expect, test } from "@playwright/test";
import { addWeight, signUp } from "./helpers";

test("end a goal and get asked for a new one", async ({ page }) => {
	await signUp(page);
	await addWeight(page, "82");

	await page.getByRole("button", { name: "Set goal" }).first().click();
	await page.getByLabel(/Target weight/).fill("78");
	await page.getByRole("button", { name: "Save goal" }).click();
	await expect(page.getByText("4.0 kg to go")).toBeVisible();

	await page.getByRole("button", { name: "Edit goal" }).click();
	await page.getByRole("button", { name: "End goal" }).click();
	await page
		.getByRole("alertdialog")
		.getByRole("button", { name: "End goal" })
		.click();

	await expect(page.getByText("Goal ended")).toBeVisible();
	await expect(page.getByText("4.0 kg to go")).toBeHidden();

	await page.reload();
	await expect(
		page.getByRole("button", { name: "Set goal" }).first(),
	).toBeVisible();
	await expect(page.getByRole("button", { name: "Edit goal" })).toBeHidden();
});

test("set and edit the goal from the weight card", async ({ page }) => {
	await signUp(page);
	await addWeight(page, "82");
	const card = page.getByRole("region", { name: "Progress" });

	await expect(page.getByRole("button", { name: "Set goal" })).toHaveCount(1);
	await card.getByRole("button", { name: "Set goal" }).click();
	await page.getByLabel(/Target weight/).fill("78");
	await page.getByRole("button", { name: "Save goal" }).click();

	await card.getByRole("button", { name: "Edit goal" }).click();
	await expect(page.getByLabel(/Target weight/)).toHaveValue("78");
});

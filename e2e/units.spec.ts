import { expect, test } from "@playwright/test";
import { addWeight, signUp } from "./helpers";

test("switch to pounds and enter weights in pounds", async ({ page }) => {
	await signUp(page);

	await page.getByRole("button", { name: "Account menu" }).click();
	await page.getByRole("menuitemradio", { name: "Pounds" }).click();
	await page.keyboard.press("Escape");

	await addWeight(page, "155", "lb");
	await expect(page.getByText("155.0 lb").first()).toBeVisible();

	await page.getByRole("button", { name: "Account menu" }).click();
	await page.getByRole("menuitemradio", { name: "Kilograms" }).click();
	await page.keyboard.press("Escape");
	await expect(page.getByText("70.3 kg").first()).toBeVisible();
});

import { expect, test } from "@playwright/test";
import { addWeight, signUp } from "./helpers";

test("switch to pounds and enter weights in pounds", async ({ page }) => {
	await signUp(page);

	await page.getByRole("radio", { name: "Pounds" }).click();
	await expect(page.getByRole("radio", { name: "Pounds" })).toHaveAttribute(
		"aria-checked",
		"true",
	);

	await addWeight(page, "155", "lb");
	await expect(page.getByText("155.0 lb").first()).toBeVisible();

	await page.getByRole("radio", { name: "Kilograms" }).click();
	await expect(page.getByText("70.3 kg").first()).toBeVisible();
});

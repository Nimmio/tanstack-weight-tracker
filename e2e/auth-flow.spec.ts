import { expect, test } from "@playwright/test";
import { addWeight, signUp } from "./helpers";

test("sign up, set a goal, add a weight, and see the chart", async ({
	page,
}) => {
	await signUp(page);

	await page.getByRole("button", { name: "Set goal" }).first().click();
	await page.getByLabel("Target weight (kg)").fill("70");
	await page.getByRole("button", { name: "Save goal" }).click();
	await expect(page.getByRole("dialog")).toBeHidden();

	await addWeight(page, "72.4");
	await expect(page.getByText("72.4 kg").first()).toBeVisible();
	await expect(page.getByText("70.0").first()).toBeVisible();
	await expect(
		page.getByRole("figure", { name: "Weight trend" }),
	).toBeVisible();
});

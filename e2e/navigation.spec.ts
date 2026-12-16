import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("history is reachable from the dashboard without opening a menu", async ({
	page,
}) => {
	await signUp(page);

	await page.getByRole("link", { name: "History" }).click();

	await expect(page).toHaveURL(/\/history$/);
	await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
});

test("mobile tab bar fits at 320px and includes history", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 720 });
	await signUp(page);

	const historyLink = page.getByRole("link", { name: "History" });
	await expect(historyLink).toBeVisible();
	const overflow = await page.evaluate(
		() =>
			document.documentElement.scrollWidth -
			document.documentElement.clientWidth,
	);
	expect(overflow).toBeLessThanOrEqual(0);

	await historyLink.click();
	await expect(page).toHaveURL(/\/history$/);
});

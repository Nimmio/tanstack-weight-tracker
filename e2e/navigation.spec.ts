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

test("mobile add button sits inside the tab bar and opens its menu", async ({
	page,
}) => {
	const viewport = { width: 375, height: 720 };
	await page.setViewportSize(viewport);
	await signUp(page);

	const addButton = page.getByRole("button", { name: "Add", exact: true });
	await expect(addButton).toBeVisible();
	const button = await addButton.boundingBox();
	const tabBar = await page
		.getByRole("navigation", { name: "Mobile main navigation" })
		.boundingBox();
	if (!button || !tabBar) throw new Error("Expected add button and tab bar");

	// Fully on screen and in the lower half.
	expect(button.x).toBeGreaterThanOrEqual(0);
	expect(button.x + button.width).toBeLessThanOrEqual(viewport.width);
	expect(button.y).toBeGreaterThan(viewport.height / 2);
	expect(button.y + button.height).toBeLessThanOrEqual(viewport.height);

	const centerY = button.y + button.height / 2;
	expect(centerY).toBeGreaterThanOrEqual(tabBar.y);
	expect(centerY).toBeLessThanOrEqual(tabBar.y + tabBar.height);

	await addButton.click();
	await expect(
		page.getByRole("menuitem", { name: /Add weight/ }),
	).toBeVisible();
});

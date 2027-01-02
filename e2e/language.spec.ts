import { expect, type Page, test } from "@playwright/test";
import { signUp, waitForHydration } from "./helpers";

test.use({ colorScheme: "light" });

/**
 * Picks a radio option from an open menu. Radix detaches the item while the
 * menu closes, which can race Playwright's actionability checks.
 *
 * @param page - The Playwright page.
 * @param name - The accessible option name.
 */
async function chooseOption(page: Page, name: string) {
	const option = page.getByRole("menuitemradio", { name });
	await option.waitFor();
	await option.evaluate((element) => (element as HTMLElement).click());
}

test("switching to German keeps the URL working and the system theme applies", async ({
	page,
}) => {
	await page.goto("/login");
	await page.waitForFunction(
		() => document.documentElement.dataset.hydrated === "true",
	);

	// Start from a fixed dark theme so switching back to the system theme has a
	// visible effect.
	await page.getByRole("button", { name: "System" }).click();
	await chooseOption(page, "Dark");
	await expect(page.locator("html")).toHaveClass(/dark/);

	// Switching the language navigates to the localized `/de/...` URL, which must
	// still resolve instead of showing the error page.
	await page.getByRole("button", { name: "English" }).click();
	await chooseOption(page, "Deutsch");

	await expect(page).toHaveURL(/\/de\/login$/);
	await expect(
		page.getByText("Willkommen zurück", { exact: true }),
	).toBeVisible();
	await expect(page).toHaveTitle("Anmelden · Gewichtstracker");
	await expect(page.locator("html")).toHaveAttribute("lang", "de");

	await page.getByRole("button", { name: "Dunkel" }).click();
	await chooseOption(page, "System");
	await expect(page.locator("html")).toHaveClass(/light/);
	await expect(page.locator("html")).not.toHaveClass(/dark/);
	await expect(
		page.getByText("Willkommen zurück", { exact: true }),
	).toBeVisible();
	await expect(
		page.getByText("Diese Seite konnte nicht geladen werden"),
	).toHaveCount(0);
});

test("uses localized document titles on German app routes", async ({
	page,
}) => {
	await signUp(page);

	await page.goto("/de/history");
	await expect(page).toHaveTitle("Verlauf · Gewichtstracker");
	await page.goto("/de/settings");
	await expect(page).toHaveTitle("Einstellungen · Gewichtstracker");
	await page.goto("/de/photos");
	await expect(page).toHaveTitle("Fotos · Gewichtstracker");
});

test("remembers the chosen language for addresses without a prefix", async ({
	page,
}) => {
	await page.goto("/login");
	await waitForHydration(page);
	await page.getByRole("button", { name: "English" }).click();
	await chooseOption(page, "Deutsch");
	await expect(page).toHaveURL(/\/de\/login$/);

	await page.goto("/login");
	await expect(page).toHaveURL(/\/de\/login$/);
	await expect(page.locator("html")).toHaveAttribute("lang", "de");

	await waitForHydration(page);
	await page.getByRole("button", { name: "Deutsch" }).click();
	await chooseOption(page, "Englisch");
	await expect(page).toHaveURL((url) => url.pathname === "/login");

	await page.goto("/login");
	await expect(page).toHaveURL((url) => url.pathname === "/login");
	await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("opening a German address does not count as choosing German", async ({
	context,
	page,
}) => {
	await page.goto("/de/history");
	await waitForHydration(page);

	const cookies = await context.cookies();
	expect(cookies.map((cookie) => cookie.name)).not.toContain(
		"PARAGLIDE_LOCALE",
	);
});

test.describe("with a German browser", () => {
	test.use({ locale: "de-DE" });

	test("shows German without storing a choice", async ({ context, page }) => {
		await page.goto("/login");
		await expect(page).toHaveURL(/\/de\/login$/);
		await expect(page.locator("html")).toHaveAttribute("lang", "de");
		await waitForHydration(page);

		const cookies = await context.cookies();
		expect(cookies.map((cookie) => cookie.name)).not.toContain(
			"PARAGLIDE_LOCALE",
		);
	});
});

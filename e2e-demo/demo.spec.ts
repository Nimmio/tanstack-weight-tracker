import { expect, type Page, test } from "@playwright/test";

/**
 * Collects everything that must not happen on a static host: errors, failed
 * requests, and requests that leave the folder of the demo.
 *
 * @param page - The page to watch.
 * @param baseURL - Address of the demo.
 * @returns The problems found so far.
 */
function watchProblems(page: Page, baseURL = ""): string[] {
	const problems: string[] = [];
	page.on("console", (message) => {
		if (["error", "warning"].includes(message.type())) {
			problems.push(`console: ${message.text()}`);
		}
	});
	page.on("pageerror", (error) => problems.push(`error: ${error.message}`));
	page.on("requestfailed", (request) =>
		problems.push(`failed: ${request.url()}`),
	);
	page.on("response", (response) => {
		if (response.status() >= 400) {
			problems.push(`${response.status()}: ${response.url()}`);
		}
	});
	page.on("request", (request) => {
		const url = request.url();
		if (!/^(data|blob):/.test(url) && !url.startsWith(baseURL)) {
			problems.push(`outside the demo: ${url}`);
		}
	});
	return problems;
}

test("works as static files under a sub path", async ({ page, baseURL }) => {
	const problems = watchProblems(page, baseURL);
	await page.goto("./");

	await expect(page.getByRole("heading", { name: "Hi Alex" })).toBeVisible();
	await expect(page.getByText("Demo with sample data.")).toBeVisible();
	await expect(page.locator(".recharts-line").first()).toBeVisible();
	await expect(page).toHaveTitle(/Weight Tracker/);

	// Today already has an entry, so free the day first.
	const recent = page.getByRole("table");
	await recent
		.getByRole("button", { name: /^Delete entry from/ })
		.first()
		.click();
	await expect(page.getByText("Weight deleted")).toBeVisible();
	await page.getByRole("button", { name: "Add", exact: true }).click();
	await page.getByRole("menuitem", { name: /Add weight/ }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel("Weight (kg)").fill("81.3");
	await dialog.getByRole("button", { name: "Save weight" }).click();
	await expect(dialog).toBeHidden();
	await expect(recent.getByText("81.3 kg").first()).toBeVisible();

	await page.reload();
	await expect(recent.getByText("81.3 kg").first()).toBeVisible();

	await page.getByRole("link", { name: "Photos", exact: true }).click();
	await expect(page.getByRole("img", { name: /Progress on/ })).toHaveCount(6);
	await page.getByRole("button", { name: "Compare" }).click();
	await expect(page.getByRole("dialog").getByRole("img")).toHaveCount(2);
	await page.keyboard.press("Escape");

	await page.getByRole("button", { name: "Account menu" }).click();
	await expect(page.getByRole("menuitem", { name: "Sign out" })).toHaveCount(0);
	await page.getByRole("menuitemradio", { name: "Deutsch" }).click();
	await expect(page.getByText("Demo mit Beispieldaten.")).toBeVisible();
	await expect(page.locator("html")).toHaveAttribute("lang", "de");
	await page.reload();
	await expect(
		page.getByRole("button", { name: "Foto hinzufügen" }),
	).toBeVisible();

	await page.getByRole("link", { name: "Übersicht" }).first().click();
	const entries = page.getByRole("table");
	await expect(entries.getByText("81,3 kg").first()).toBeVisible();
	await page.getByRole("button", { name: "Zurücksetzen" }).click();
	await expect(entries.getByText("82,0 kg").first()).toBeVisible();
	await expect(entries.getByText("81,3 kg")).toHaveCount(0);

	expect(problems).toEqual([]);
});

test("keeps an uploaded photo in the browser", async ({ page, baseURL }) => {
	const problems = watchProblems(page, baseURL);
	await page.goto("./#/photos");
	await page.getByRole("button", { name: "Add photo" }).first().click();
	const image = await page.screenshot();
	await page.locator("#photo-file").setInputFiles({
		name: "photo.png",
		mimeType: "image/png",
		buffer: image,
	});
	await page.getByRole("button", { name: "Upload", exact: true }).click();
	await expect(page.getByRole("dialog")).toBeHidden();
	const photos = page.getByRole("img", { name: /Progress on/ });
	await expect(photos).toHaveCount(7);
	await expect
		.poll(() =>
			photos.first().evaluate((img: HTMLImageElement) => img.naturalWidth),
		)
		.toBeGreaterThan(0);

	await page.reload();
	await expect(photos).toHaveCount(6);
	expect(problems).toEqual([]);
});

test("opens the dashboard instead of sign-in pages", async ({ page }) => {
	for (const path of ["login", "signup", "forgot-password", "api/export"]) {
		await page.goto(`./#/${path}`);
		await expect(page.getByRole("heading", { name: "Hi Alex" })).toBeVisible();
		await expect(page).toHaveURL(/#\/$/);
	}
});

test.describe("German browser", () => {
	test.use({ locale: "de-DE", viewport: { width: 320, height: 700 } });

	test("starts in German and fits a small phone", async ({ page }) => {
		await page.goto("./#/settings");
		await expect(
			page.getByRole("heading", { name: "Einstellungen" }),
		).toBeVisible();
		for (const name of ["Zurücksetzen", /^Quellcode/]) {
			const control = page
				.getByRole("complementary")
				.getByRole(name === "Zurücksetzen" ? "button" : "link", { name });
			const box = await control.boundingBox();
			expect(box?.width).toBeGreaterThanOrEqual(40);
			expect(box?.height).toBeGreaterThanOrEqual(40);
		}
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(overflow).toBeLessThanOrEqual(0);
	});
});

test("offers an image for link previews", async ({ page, request }) => {
	await page.goto("./");
	const image = await page
		.locator('meta[property="og:image"]')
		.getAttribute("content");

	expect(image).toMatch(/^https:\/\/.+\/preview\.png$/);
	const response = await request.get(new URL("preview.png", page.url()).href);
	expect(response.headers()["content-type"]).toBe("image/png");
});

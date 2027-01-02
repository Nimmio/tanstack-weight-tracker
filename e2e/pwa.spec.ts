import { expect, test } from "@playwright/test";

test("serves a valid installable web manifest", async ({ request }) => {
	const response = await request.get("/manifest.webmanifest");

	expect(response.ok()).toBe(true);
	const manifest = (await response.json()) as {
		name?: string;
		start_url?: string;
		display?: string;
		theme_color?: string;
		background_color?: string;
		icons?: Array<{ src?: string; sizes?: string; purpose?: string }>;
	};
	expect(manifest.name).toBeTruthy();
	expect(manifest.start_url).toBe("/");
	expect(manifest.display).toBe("standalone");
	expect(manifest.theme_color).toBeTruthy();
	expect(manifest.background_color).toBeTruthy();
	expect(manifest.icons).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ sizes: "192x192" }),
			expect.objectContaining({ sizes: "512x512" }),
			expect.objectContaining({ sizes: "512x512", purpose: "maskable" }),
		]),
	);
});

test("serves the offline fallback page", async ({ request }) => {
	const response = await request.get("/offline.html");

	expect(response.ok()).toBe(true);
	const html = await response.text();
	expect(html).toContain("You're offline");
	expect(html).toContain("Du bist offline");
	expect(html).toContain("Erneut versuchen");
	expect(html).not.toContain("<script");
});

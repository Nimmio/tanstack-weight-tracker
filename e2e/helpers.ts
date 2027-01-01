import { expect, type Page } from "@playwright/test";
import { Client } from "pg";

/** A password that satisfies the server policy and is not commonly breached. */
export const E2E_PASSWORD = "correct-horse-battery";

/** A valid 60x80 PNG with correct checksums, so the server can decode it. */
export const TINY_PNG = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAADwAAABQCAIAAADKqIEEAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAApUlEQVRoge2SAQ3AQAyE6unE4akqJ+P6GQkCCGGyPMfUDaI09aJxDyyNe+xRpm4QpakXjXtgadxjjzJ1gyhNvWjcA0vjHnuUqRtEaepF4x5YGvfYo0zdIEpTLxr3wNK4xx5l6gZRmnrRuAeWxj32KFM3iNLUi8Y9sDTusUeZukGUpl407oGlcY89ytQNojT1onEPLI177FGmbhClqReNe2BpfrHHB3u36GnzUq84AAAAAElFTkSuQmCC",
	"base64",
);

/**
 * Creates a unique email for an e2e account.
 *
 * @param prefix - A readable prefix.
 * @returns A unique email address.
 */
export function uniqueEmail(prefix: string): string {
	return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

/**
 * Marks an e2e account's email as verified. Production requires verification;
 * the console-only email sender cannot be clicked from a test.
 *
 * @param email - The account email.
 */
async function markEmailVerified(email: string): Promise<void> {
	const client = new Client({ connectionString: process.env.DATABASE_URL });
	await client.connect();
	try {
		await client.query(
			'UPDATE "user" SET "emailVerified" = true WHERE email = $1',
			[email],
		);
	} finally {
		await client.end();
	}
}

/**
 * Reads the newest password-reset token for an account.
 *
 * @param email - The account email.
 * @returns The reset token.
 */
export async function getResetToken(email: string): Promise<string> {
	const client = new Client({ connectionString: process.env.DATABASE_URL });
	await client.connect();
	try {
		const result = await client.query<{ identifier: string }>(
			`SELECT v.identifier
			 FROM verification v
			 JOIN "user" u ON u.id = v.value
			 WHERE u.email = $1 AND v.identifier LIKE 'reset-password:%'
			 ORDER BY v."createdAt" DESC
			 LIMIT 1`,
			[email],
		);
		const identifier = result.rows[0]?.identifier;
		if (!identifier) throw new Error("Reset token not found");
		return identifier.slice("reset-password:".length);
	} finally {
		await client.end();
	}
}

/**
 * Waits until React has hydrated the page. Filling a form earlier can lose the
 * input or make the browser submit the form natively.
 *
 * @param page - The Playwright page.
 */
export async function waitForHydration(page: Page): Promise<void> {
	await page.waitForFunction(
		() => document.documentElement.dataset.hydrated === "true",
	);
}

/**
 * Signs up through the UI, verifies the account in the database, then signs in.
 *
 * @param page - The Playwright page.
 * @param options - Optional unit and email.
 */
export async function signUp(
	page: Page,
	options: { email?: string; unit?: "kg" | "lb" } = {},
) {
	const email = options.email ?? uniqueEmail("user");
	await page.goto("/signup");
	await waitForHydration(page);
	await page.getByLabel("Name").fill("Playwright User");
	await page.getByLabel("Email").fill(email);
	await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
	await page.getByLabel("Confirm password").fill(E2E_PASSWORD);
	if (options.unit === "lb") {
		await page.getByRole("radio", { name: "Pounds" }).click();
	}
	await page.getByRole("button", { name: "Create account" }).click();
	await page.waitForFunction(
		() =>
			window.location.pathname === "/" ||
			document.body.innerText.includes("Check your email"),
	);

	await markEmailVerified(email);
	if (new URL(page.url()).pathname === "/") {
		return email;
	}

	await page.goto("/login");
	await waitForHydration(page);
	await page.getByLabel("Email").fill(email);
	await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole("heading", { name: /progress/ })).toBeVisible();
	return email;
}

/**
 * Adds a weight through the header quick-add dialog.
 *
 * @param page - The Playwright page.
 * @param weight - The display-unit value to type.
 * @param unit - "kg" or "lb" for the input label.
 */
export async function addWeight(
	page: Page,
	weight: string,
	unit: "kg" | "lb" = "kg",
) {
	await page.getByRole("button", { name: "Add", exact: true }).click();
	await page.getByRole("menuitem", { name: /Add weight/ }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel(`Weight (${unit})`).fill(weight);
	await dialog.getByRole("button", { name: "Save weight" }).click();
	await expect(page.getByRole("dialog")).toBeHidden();
}

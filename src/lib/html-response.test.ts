import { afterEach, describe, expect, it } from "vitest";
import { overwriteGetLocale } from "#/paraglide/runtime";
import {
	appHomePath,
	appPageOptions,
	escapeHtml,
	htmlPageResponse,
	htmlResponse,
} from "./html-response";

describe("escapeHtml", () => {
	it("escapes HTML-significant characters", () => {
		expect(escapeHtml(`<a href="x" title='y'>&`)).toBe(
			"&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;",
		);
	});
});

describe("htmlResponse", () => {
	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it("escapes the message and renders a safe link", async () => {
		const response = htmlResponse(`<script>alert("x")</script>`, 400, {
			lang: "de",
			title: "Weight Tracker",
			link: { href: "/de/", label: "<Open>" },
		});

		expect(response.status).toBe(400);
		expect(response.headers.get("Content-Type")).toBe(
			"text/html; charset=utf-8",
		);
		expect(response.headers.get("Cache-Control")).toBe("no-store");
		const body = await response.text();
		expect(body).toContain(`lang="de"`);
		expect(body).not.toContain("<script>");
		expect(body).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
		expect(body).toContain(`href="/de/"`);
		expect(body).toContain("&lt;Open&gt;");
	});

	it("uses the active locale for the lang attribute by default", async () => {
		overwriteGetLocale(() => "de");

		const body = await htmlResponse("Hallo", 200).text();

		expect(body).toContain(`<html lang="de">`);
	});
});

describe("shared page options", () => {
	it("maps locales to their app root paths", () => {
		expect(appHomePath("en")).toBe("/");
		expect(appHomePath("de")).toBe("/de/");
	});

	it("localizes title, lang, and back link", () => {
		expect(appPageOptions("de")).toMatchObject({
			lang: "de",
			title: "Gewichtstracker",
			link: { href: "/de/", label: "Gewichtstracker öffnen" },
		});
		expect(appPageOptions("en")).toMatchObject({
			lang: "en",
			title: "Weight Tracker",
			link: { href: "/", label: "Open Weight Tracker" },
		});
	});
});

describe("htmlPageResponse", () => {
	it("escapes the title and lang but keeps trusted body markup", async () => {
		const response = htmlPageResponse({
			lang: `de"`,
			title: `<Title>`,
			bodyHtml: `<p><strong>Body</strong></p>`,
			status: 200,
		});

		const body = await response.text();
		expect(body).toContain(`lang="de&quot;"`);
		expect(body).toContain("<title>&lt;Title&gt;</title>");
		expect(body).toContain("<p><strong>Body</strong></p>");
	});
});

import { readFileSync } from "node:fs";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv } from "vite";

// Baked in at build time so the footer can show the built version without
// shipping package.json or fetching anything at runtime.
const appVersion = (
	JSON.parse(
		readFileSync(new URL("./package.json", import.meta.url), "utf8"),
	) as { version: string }
).version;

const isProduction = process.env.NODE_ENV === "production";
const loadedEnv = loadEnv(
	isProduction ? "production" : "development",
	process.cwd(),
	"",
);
const s3Origin = new URL(
	process.env.S3_ENDPOINT ?? loadedEnv.S3_ENDPOINT ?? "http://localhost:3900",
).origin;
const connectSources = isProduction
	? `'self' ${s3Origin}`
	: `'self' ${s3Origin} ws://localhost:*`;
// `script-src` and `style-src` allow 'unsafe-inline' as a deliberate tradeoff:
// TanStack Start emits inline hydration/bootstrap scripts, and its Vite plugin
// has no built-in CSP nonce support (verified against the installed
// @tanstack/react-start README/package; wiring nonces would need custom
// middleware). Inline styles are also used by React style attributes. Tighten
// this only together with a nonce/hash-based CSP setup.
const contentSecurityPolicy = [
	"default-src 'self'",
	`img-src 'self' data: blob: ${s3Origin}`,
	`connect-src ${connectSources}`,
	"script-src 'self' 'unsafe-inline'",
	"style-src 'self' 'unsafe-inline'",
	"frame-ancestors 'none'",
	"base-uri 'none'",
	"form-action 'self'",
	"object-src 'none'",
].join("; ");

const securityHeaders: Record<string, string> = {
	"X-Content-Type-Options": "nosniff",
	"X-Frame-Options": "DENY",
	"Referrer-Policy": "strict-origin-when-cross-origin",
	"Permissions-Policy": "camera=(), microphone=(), geolocation=()",
	"Cross-Origin-Opener-Policy": "same-origin",
	"Content-Security-Policy": contentSecurityPolicy,
	...(isProduction
		? { "Strict-Transport-Security": "max-age=63072000; includeSubDomains" }
		: {}),
};

// Content-hashed build output never changes for a given URL, so it can be cached
// indefinitely. Unhashed static files stay revalidated/day-cached, and HTML plus
// server functions are the only responses marked `no-store`.
const staticFileCacheRules = Object.fromEntries(
	[
		"/favicon.svg",
		"/apple-touch-icon.png",
		"/icon-192.png",
		"/icon-512.png",
		"/icon-maskable-512.png",
	].map((path) => [
		path,
		{ headers: { "Cache-Control": "public, max-age=86400" } },
	]),
);

/**
 * Splits large, rarely changing vendor groups into long-cached chunks. Radix,
 * TanStack, the calendar/date picker, and Paraglide messages stay on automatic
 * chunking: grouping all Radix primitives pulled route-only dialogs/selects
 * into the initial chunk, grouping TanStack made Rolldown inline the other
 * vendor groups back into the entry, the lazy calendar must keep its chunk, and
 * each route already imports only the Paraglide message modules it renders.
 *
 * @param id - Absolute module id.
 * @returns Chunk name for grouped vendor modules, otherwise undefined.
 */
function manualChunks(id: string): string | undefined {
	if (!id.includes("node_modules")) {
		return undefined;
	}
	if (
		id.includes("/node_modules/react/") ||
		id.includes("/node_modules/react-dom/") ||
		id.includes("/node_modules/scheduler/")
	) {
		return "vendor-react";
	}
	if (id.includes("/node_modules/zod/")) {
		return "vendor-zod";
	}
	if (
		id.includes("/node_modules/better-auth/") ||
		id.includes("/node_modules/@better-auth/") ||
		id.includes("/node_modules/better-call/") ||
		id.includes("/node_modules/@better-fetch/")
	) {
		return "vendor-auth";
	}
	if (
		id.includes("/node_modules/sonner/") ||
		id.includes("/node_modules/tailwind-merge/") ||
		id.includes("/node_modules/cn/") ||
		id.includes("/node_modules/clsx/")
	) {
		return "vendor-ui";
	}
	return undefined;
}

const config = defineConfig({
	define: {
		__APP_VERSION__: JSON.stringify(appVersion),
	},
	resolve: { tsconfigPaths: true },
	build: {
		// The CSP has no `data:` source for fonts, so small ones must stay files.
		// Everything else keeps Vite's default size limit.
		assetsInlineLimit: (filePath) =>
			/\.woff2?$/.test(filePath) ? false : undefined,
		rollupOptions: {
			output: {
				manualChunks,
			},
		},
	},
	plugins: [
		devtools(),
		paraglideVitePlugin({
			project: "./project.inlang",
			outdir: "./src/paraglide",
			strategy: ["url", "baseLocale"],
		}),
		nitro({
			rollupConfig: { external: [/^@sentry\//] },
			// Nitro matches route rules from least to most specific and shallow-merges
			// their options. Every rule here contributes to the single `headers`
			// option, so a more specific Cache-Control replaces the broader one.
			// `/**` supplies the hardening headers. `/*` adds `no-store` and also
			// matches nested paths, so every static file that may be cached needs
			// its own rule below, like `/manifest.webmanifest` and `/sw.js`.
			routeRules: {
				"/**": { headers: securityHeaders },
				"/_serverFn/**": { headers: { "Cache-Control": "no-store" } },
				"/*": { headers: { "Cache-Control": "no-store" } },
				"/de/**": { headers: { "Cache-Control": "no-store" } },
				"/en/**": { headers: { "Cache-Control": "no-store" } },
				"/assets/**": {
					headers: { "Cache-Control": "public, max-age=31536000, immutable" },
				},
				"/sw.js": { headers: { "Cache-Control": "no-cache" } },
				"/manifest.webmanifest": {
					headers: { "Cache-Control": "no-cache" },
				},
				"/offline.html": { headers: { "Cache-Control": "no-cache" } },
				...staticFileCacheRules,
			},
		}),
		tailwindcss(),
		tanstackStart(),
		viteReact(),
		babel({ presets: [reactCompilerPreset()] }),
	],
});

export default config;

import { paraglideVitePlugin } from "@inlang/paraglide-js";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv } from "vite";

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

const config = defineConfig({
	resolve: { tsconfigPaths: true },
	plugins: [
		devtools(),
		paraglideVitePlugin({
			project: "./project.inlang",
			outdir: "./src/paraglide",
			strategy: ["url", "baseLocale"],
		}),
		nitro({
			rollupConfig: { external: [/^@sentry\//] },
			routeRules: {
				"/**": { headers: securityHeaders },
				"/_serverFn/**": { headers: { "Cache-Control": "no-store" } },
				"/*": { headers: { "Cache-Control": "no-store" } },
				"/de/**": { headers: { "Cache-Control": "no-store" } },
				"/en/**": { headers: { "Cache-Control": "no-store" } },
			},
		}),
		tailwindcss(),
		tanstackStart(),
		viteReact(),
		babel({ presets: [reactCompilerPreset()] }),
	],
});

export default config;

import {
	copyFileSync,
	existsSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { THEME_INIT_SCRIPT } from "./src/lib/theme.ts";

const projectDir = fileURLToPath(new URL(".", import.meta.url));
const srcDir = join(projectDir, "src");
const demoDir = join(srcDir, "demo");
const overridesDir = join(demoDir, "overrides");
const outDir = join(projectDir, "dist-demo");
/** Public address of the demo; link previews ignore relative image addresses. */
const demoUrl = "https://nimmio.github.io/tanstack-weight-tracker/";

const { version } = JSON.parse(
	readFileSync(join(projectDir, "package.json"), "utf8"),
) as { version: string };

/** Files in `src` that must never end up in the demo. */
const SERVER_FILES =
	/^(?:features\/.*\/server\/|generated\/|paraglide\/server|(?:db|env|server|start|router)\.ts|lib\/(?:auth|email|rate-limit|limits|s3|s3-client|s3-objects)\.ts|.*\.server\.ts)/;
/** Packages that only the server uses. */
const SERVER_PACKAGES =
	/\/node_modules\/(?:@aws-sdk|@prisma|prisma|pg|@?better-auth|nodemailer|sharp|archiver|nitro|@t3-oss|@tanstack\/(?:react-start|start-))/;

/**
 * Turns the app into a demo without a server, without touching its code:
 *
 * - A file in `src/demo/overrides` replaces the file with the same path in
 *   `src`. The override itself can still import the original.
 * - Routes outside the signed-in area lead to the dashboard.
 * - Loading server code stops the build.
 *
 * @returns The Vite plugin.
 */
function demoOverrides(): Plugin {
	return {
		name: "demo-overrides",
		enforce: "pre",
		async resolveId(source, importer, options) {
			if (source === "@tanstack/react-start") {
				return join(demoDir, "stubs/react-start.ts");
			}
			const resolved = await this.resolve(source, importer, {
				...options,
				skipSelf: true,
			});
			if (!resolved || resolved.external) return resolved;

			const file = resolved.id.split("?")[0];
			const path = relative(srcDir, file);
			if (!path.startsWith("..")) {
				if (/^routes\/(?!_authed|__root)/.test(path)) {
					return `${join(demoDir, "redirect-route.ts")}?route=${encodeURIComponent(path)}`;
				}
				const override = join(overridesDir, path);
				if (importer?.split("?")[0] !== override && existsSync(override)) {
					return override;
				}
			}
			if (SERVER_FILES.test(path) || SERVER_PACKAGES.test(file)) {
				this.error(`${importer} loads server code into the demo: ${file}`);
			}
			return resolved;
		},
	};
}

/**
 * Prepares the page and the copied public files for a folder on any host.
 *
 * @returns The Vite plugin.
 */
function staticHosting(): Plugin {
	return {
		name: "demo-static-hosting",
		transformIndexHtml: () => [
			{ tag: "script", children: THEME_INIT_SCRIPT, injectTo: "head-prepend" },
			...Object.entries({
				"og:url": demoUrl,
				"og:image": `${demoUrl}preview.png`,
				"og:image:width": "1200",
				"og:image:height": "630",
				"og:image:alt": "The weight tracker on a phone and on a desktop",
			}).map(([property, content]) => ({
				tag: "meta",
				attrs: { property, content },
			})),
		],
		writeBundle() {
			copyFileSync(join(demoDir, "preview.png"), join(outDir, "preview.png"));
			// The demo has no service worker; offline use needs the real app.
			rmSync(join(outDir, "sw.js"));
			rmSync(join(outDir, "offline.html"));
			const manifestPath = join(outDir, "manifest.webmanifest");
			const { id: _id, ...manifest } = JSON.parse(
				readFileSync(manifestPath, "utf8"),
			) as { id: string; icons: Array<{ src: string }> };
			writeFileSync(
				manifestPath,
				JSON.stringify({
					...manifest,
					name: "Weight Tracker Demo",
					start_url: "./",
					scope: "./",
					icons: manifest.icons.map((icon) => ({
						...icon,
						src: `.${icon.src}`,
					})),
				}),
			);
		},
	};
}

/** Builds the demo: static files that run in any folder without a server. */
export default defineConfig({
	root: demoDir,
	// Relative addresses, so the folder can be served under any path.
	base: "./",
	publicDir: join(projectDir, "public"),
	cacheDir: join(projectDir, "node_modules/.vite-demo"),
	define: { __APP_VERSION__: JSON.stringify(version) },
	resolve: { alias: { "#": srcDir } },
	build: { outDir, emptyOutDir: true },
	plugins: [
		demoOverrides(),
		staticHosting(),
		tailwindcss(),
		viteReact(),
		babel({ presets: [reactCompilerPreset()] }),
	],
});

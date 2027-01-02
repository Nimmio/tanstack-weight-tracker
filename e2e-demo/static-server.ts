import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const TYPES: Record<string, string> = {
	".css": "text/css",
	".html": "text/html",
	".js": "text/javascript",
	".png": "image/png",
	".svg": "image/svg+xml",
	".webmanifest": "application/manifest+json",
	".woff2": "font/woff2",
};

const root = fileURLToPath(new URL("../dist-demo", import.meta.url));
const [port = "3101", basePath = "/"] = process.argv.slice(2);

/**
 * Serves the built demo like a plain static host: only existing files below the
 * sub path, no fallback page.
 */
createServer(async (request, response) => {
	const { pathname } = new URL(request.url ?? "/", "http://localhost");
	try {
		if (!pathname.startsWith(basePath)) throw new Error("Outside the sub path");
		const path = normalize(`/${pathname.slice(basePath.length)}`);
		const file = join(root, path === "/" ? "index.html" : path);
		const body = await readFile(file);
		response.writeHead(200, {
			"Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
		});
		response.end(body);
	} catch {
		response.writeHead(404).end("Not found");
	}
}).listen(Number(port), "127.0.0.1");

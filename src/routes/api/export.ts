import { createFileRoute } from "@tanstack/react-router";
import { getRequestHeaders } from "@tanstack/react-start/server";
import {
	collectExportData,
	MAX_EXPORT_BYTES,
} from "#/features/export/export.service";
import { createExportZipStream } from "#/features/export/export.zip";
import { AppError, isAppError } from "#/lib/errors";
import { consumeRateLimit } from "#/lib/rate-limit";
import { requireUser } from "#/lib/session.server";

const EXPORT_WINDOW_SECONDS = 60 * 60;
const EXPORT_MAX = process.env.NODE_ENV === "production" ? 1 : 1000;

/**
 * Handles the authenticated full-data export request.
 *
 * @returns A streaming ZIP response or an error response.
 */
async function handleExport(): Promise<Response> {
	try {
		const headers = getRequestHeaders();
		const user = await requireUser(headers);
		const allowed = await consumeRateLimit(
			`export:${user.id}`,
			EXPORT_WINDOW_SECONDS,
			EXPORT_MAX,
		);
		if (!allowed) {
			throw new AppError(
				"Too many export requests. Try again later.",
				"TOO_MANY_REQUESTS",
			);
		}

		const data = await collectExportData(user.id);
		if (data.totalPhotoBytes > MAX_EXPORT_BYTES) {
			return Response.json({ error: "Export is too large" }, { status: 413 });
		}

		const stream = createExportZipStream(user.id, data);
		return new Response(stream, {
			status: 200,
			headers: {
				"Content-Type": "application/zip",
				"Content-Disposition":
					'attachment; filename="weight-tracker-export.zip"',
				"Cache-Control": "no-store",
			},
		});
	} catch (error) {
		if (isAppError(error)) {
			const status =
				error.code === "UNAUTHORIZED"
					? 401
					: error.code === "TOO_MANY_REQUESTS"
						? 429
						: error.code === "NOT_FOUND"
							? 404
							: 400;
			return Response.json({ error: error.message }, { status });
		}
		console.error("[export] Failed to build export", error);
		return Response.json({ error: "Export failed" }, { status: 500 });
	}
}

export const Route = createFileRoute("/api/export")({
	server: {
		handlers: {
			GET: () => handleExport(),
		},
	},
});

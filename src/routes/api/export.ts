import { createFileRoute } from "@tanstack/react-router";
import { getRequestHeaders } from "@tanstack/react-start/server";
import {
	collectExportData,
	MAX_EXPORT_BYTES,
} from "#/features/export/export.service";
import { createExportZipStream } from "#/features/export/export.zip";
import { logStreamErrors } from "#/features/export/server/stream";
import { httpStatusForErrorCode, isAppError } from "#/lib/errors";
import { assertRateLimit, productionLimit } from "#/lib/limits";
import { logError } from "#/lib/logging";
import { requireUser } from "#/lib/session.server";
import { blockedCrossSiteRequest } from "./-export-guard";

const EXPORT_WINDOW_SECONDS = 60 * 60;
const EXPORT_MAX = productionLimit(1);

/**
 * Handles the authenticated full-data export request.
 *
 * @returns A streaming ZIP response or an error response.
 */
async function handleExport(): Promise<Response> {
	try {
		const headers = getRequestHeaders();
		// A GET export can be triggered by a cross-site link/image. Stop those
		// before authentication, rate-limit counters, and ZIP generation run.
		const blocked = blockedCrossSiteRequest(headers);
		if (blocked) return blocked;

		const user = await requireUser(headers);
		await assertRateLimit(
			`export:${user.id}`,
			EXPORT_WINDOW_SECONDS,
			EXPORT_MAX,
			"Too many export requests. Try again later.",
		);

		const data = await collectExportData(user.id);
		if (data.totalPhotoBytes > MAX_EXPORT_BYTES) {
			return Response.json({ error: "Export is too large" }, { status: 413 });
		}

		const stream = logStreamErrors(
			createExportZipStream(user.id, data),
			"export zip",
		);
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
			return Response.json(
				{ error: error.message },
				{ status: httpStatusForErrorCode(error.code) },
			);
		}
		logError("[export] Failed to build export:", error);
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

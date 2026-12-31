import { createFileRoute } from "@tanstack/react-router";
import { prisma } from "#/db";
import { handleHealthz } from "#/lib/healthz";

/**
 * Runs the deep health check query against PostgreSQL.
 *
 * @returns Resolves when the database answers `SELECT 1`.
 */
async function probeDatabase(): Promise<void> {
	await prisma.$queryRaw`SELECT 1`;
}

export const Route = createFileRoute("/api/healthz")({
	server: {
		handlers: {
			GET: ({ request }) => handleHealthz(request, probeDatabase),
		},
	},
});

/** Probes a dependency and resolves when it is reachable. */
export type HealthProbe = () => Promise<unknown>;

/**
 * Handles health check requests.
 *
 * Without `?deep=1` this is a cheap liveness probe that never touches the
 * database or S3. With `?deep=1` it runs the injected probe (a `SELECT 1` in
 * production) and reports `503` when it fails, for on-demand readiness checks.
 *
 * @param request - Incoming request.
 * @param probe - Deep dependency probe.
 * @returns `200 ok` when healthy, otherwise `503 unavailable`.
 */
export async function handleHealthz(
	request: Request,
	probe: HealthProbe,
): Promise<Response> {
	const url = new URL(request.url);
	if (url.searchParams.get("deep") !== "1") {
		return new Response("ok", { status: 200 });
	}
	try {
		await probe();
		return new Response("ok", { status: 200 });
	} catch (error) {
		console.error("[healthz] deep check failed", error);
		return new Response("unavailable", { status: 503 });
	}
}

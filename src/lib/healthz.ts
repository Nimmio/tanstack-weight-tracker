import { logError } from "./logging";

/** Probes a dependency and resolves when it is reachable. */
export type HealthProbe = () => Promise<unknown>;

const DEEP_CACHE_TTL_MS = 5000;

type DeepResult = {
	status: number;
	body: string;
};

type CachedDeepResult = DeepResult & {
	expiresAt: number;
};

// Caching and in-flight de-duplication are keyed by the probe function so tests
// can inject independent probes without sharing production state.
const deepCache = new WeakMap<HealthProbe, CachedDeepResult>();
const inFlightDeepChecks = new WeakMap<HealthProbe, Promise<DeepResult>>();

/**
 * Runs a deep probe and converts success or failure into a small result.
 *
 * @param probe - Deep dependency probe.
 * @returns Status and body for the health response.
 */
async function runDeepProbe(probe: HealthProbe): Promise<DeepResult> {
	try {
		await probe();
		return { status: 200, body: "ok" };
	} catch (error) {
		logError("[healthz] Deep check failed:", error);
		return { status: 503, body: "unavailable" };
	}
}

/**
 * Handles health check requests.
 *
 * Without `?deep=1` this is a cheap liveness probe that never touches the
 * database or S3. With `?deep=1` it runs the injected probe (a `SELECT 1` in
 * production) and reports `503` when it fails, for on-demand readiness checks.
 * Deep results, including failures, are cached for 5 seconds and concurrent
 * deep checks share one probe so a monitoring loop cannot hammer PostgreSQL.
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

	const cached = deepCache.get(probe);
	if (cached && cached.expiresAt > Date.now()) {
		return new Response(cached.body, { status: cached.status });
	}

	let pending = inFlightDeepChecks.get(probe);
	if (!pending) {
		pending = runDeepProbe(probe)
			.then((result) => {
				deepCache.set(probe, {
					...result,
					expiresAt: Date.now() + DEEP_CACHE_TTL_MS,
				});
				return result;
			})
			.finally(() => {
				inFlightDeepChecks.delete(probe);
			});
		inFlightDeepChecks.set(probe, pending);
	}

	const result = await pending;
	return new Response(result.body, { status: result.status });
}

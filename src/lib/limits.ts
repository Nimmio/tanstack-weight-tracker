import { env } from "#/env";
import { AppError } from "./errors";
import { consumeRateLimit } from "./rate-limit";

/** Development and test runs allow far more attempts so suites are not throttled. */
const DEV_DEFAULT_MAX = 1000;

/**
 * Returns true when the app runs in production. Centralised so every rate
 * limit uses the same source of truth instead of reading `process.env` ad hoc.
 *
 * @returns True in production.
 */
export function isProduction(): boolean {
	return env.NODE_ENV === "production";
}

/**
 * Picks the production attempt limit, falling back to a generous development
 * limit when not running in production.
 *
 * @param productionMax - Limit applied in production.
 * @param developmentMax - Limit applied in development and tests.
 * @returns The effective limit.
 */
export function productionLimit(
	productionMax: number,
	developmentMax = DEV_DEFAULT_MAX,
): number {
	return isProduction() ? productionMax : developmentMax;
}

/**
 * Consumes one attempt from a fixed-window rate-limit bucket and throws a
 * safe {@link AppError} when the limit is exhausted.
 *
 * @param key - Counter name.
 * @param windowSeconds - Length of the window in seconds.
 * @param max - Maximum number of attempts allowed in the window.
 * @param message - User-safe error message when the limit is hit.
 * @throws {AppError} With code `TOO_MANY_REQUESTS` when the bucket is full.
 */
export async function assertRateLimit(
	key: string,
	windowSeconds: number,
	max: number,
	message = "Too many requests. Try again later.",
): Promise<void> {
	const allowed = await consumeRateLimit(key, windowSeconds, max);
	if (!allowed) {
		throw new AppError(message, "TOO_MANY_REQUESTS");
	}
}

/**
 * Resolves the client IP used for IP-scoped rate limits. The forwarded header
 * is only read when an operator configured a trusted proxy header; otherwise
 * we cannot distinguish clients and return `"unknown"` instead of inventing a
 * shared identity.
 *
 * @param headers - Incoming request headers.
 * @returns The client IP, or `"unknown"` without a trusted proxy.
 */
export function clientIpFromHeaders(headers: Headers): string {
	const headerName = env.TRUSTED_PROXY_HEADER;
	if (!headerName) return "unknown";
	const forwarded = headers.get(headerName);
	const first = forwarded?.split(",")[0]?.trim();
	return first || "unknown";
}

/**
 * Builds an IP-scoped rate-limit key, or null when the client IP is unknown.
 *
 * Without a trusted proxy every request would resolve to the same `"unknown"`
 * value. Charging that value would create one global bucket that any caller
 * could exhaust to deny service for everyone, so callers skip the IP bucket
 * and rely on per-account or per-subject buckets instead.
 *
 * @param scope - Bucket prefix such as `"confirm-email"`.
 * @param ip - Result of {@link clientIpFromHeaders}.
 * @returns The IP bucket key, or null when the IP is unknown.
 */
export function ipRateLimitKey(scope: string, ip: string): string | null {
	if (!ip || ip === "unknown") return null;
	return `${scope}-ip:${ip}`;
}

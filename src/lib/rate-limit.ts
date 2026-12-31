import { prisma } from "#/db";
import { Prisma } from "../generated/prisma/client.js";

/**
 * Atomically consumes one attempt from a fixed-window counter.
 *
 * A single `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` statement performs
 * the reset-or-increment decision inside PostgreSQL, so concurrent requests
 * cannot lose increments or exceed the limit between a read and a write. The
 * window restarts when the previous attempt is older than `windowSeconds`.
 *
 * The Better Auth limiter only covers `/api/auth/*` and keys on the client IP.
 * This helper is used for per-account and server-function limits, including a
 * target-email bucket for sign-in so a spoofed forwarded header cannot brute
 * force a single account.
 *
 * @param key - Counter name, for example `sign-in-email:user@example.com`.
 * @param windowSeconds - Length of the window in seconds.
 * @param max - Maximum number of attempts allowed in the window.
 * @returns True when the attempt is allowed, false when the limit is reached.
 */
export async function consumeRateLimit(
	key: string,
	windowSeconds: number,
	max: number,
): Promise<boolean> {
	const now = BigInt(Date.now());
	const windowStart = now - BigInt(windowSeconds * 1000);
	const blockedCount = max + 1;

	const rows = await prisma.$queryRaw<Array<{ allowed: boolean }>>(
		Prisma.sql`
			INSERT INTO "rateLimit" ("id", "key", "count", "lastRequest")
			VALUES (${crypto.randomUUID()}, ${key}, 1, ${now})
			ON CONFLICT ("key") DO UPDATE SET
				"count" = CASE
					WHEN "rateLimit"."lastRequest" <= ${windowStart} THEN 1
					WHEN "rateLimit"."count" >= ${blockedCount} THEN "rateLimit"."count"
					ELSE "rateLimit"."count" + 1
				END,
				"lastRequest" = CASE
					WHEN "rateLimit"."lastRequest" <= ${windowStart} THEN ${now}
					WHEN "rateLimit"."count" >= ${max} THEN "rateLimit"."lastRequest"
					ELSE ${now}
				END
			RETURNING "count" <= ${max} AS "allowed"
		`,
	);

	return rows[0]?.allowed === true;
}

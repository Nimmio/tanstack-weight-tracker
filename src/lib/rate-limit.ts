import { prisma } from "#/db";

/**
 * Atomically consumes one attempt from a fixed-window counter.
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
	const now = Date.now();
	const windowMs = windowSeconds * 1000;

	return prisma.$transaction(async (tx) => {
		const row = await tx.rateLimit.findUnique({ where: { key } });

		if (!row || now - Number(row.lastRequest) >= windowMs) {
			await tx.rateLimit.upsert({
				where: { key },
				create: {
					id: crypto.randomUUID(),
					key,
					count: 1,
					lastRequest: BigInt(now),
				},
				update: { count: 1, lastRequest: BigInt(now) },
			});
			return true;
		}

		if (row.count >= max) return false;

		await tx.rateLimit.update({
			where: { key },
			data: { count: { increment: 1 }, lastRequest: BigInt(now) },
		});
		return true;
	});
}

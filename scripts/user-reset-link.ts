import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "../src/db";
import { env } from "../src/env";
import { logError } from "../src/lib/logging";

/**
 * Prints a one-time password-reset link for an existing account. Run it on the
 * host so the token never enters the application log:
 *
 *   npm run user:reset-link -- user@example.com
 */

const RESET_TOKEN_TTL_SECONDS = 60 * 60;

async function main() {
	const email = process.argv[2]?.trim();
	if (!email) {
		console.error("Usage: npm run user:reset-link -- <email>");
		process.exitCode = 2;
		return;
	}

	const user = await prisma.user.findUnique({ where: { email } });
	if (!user) {
		console.error(`[reset-link] No account found for ${email}`);
		process.exitCode = 1;
		return;
	}

	const token = randomBytes(24).toString("base64url");
	await prisma.verification.create({
		data: {
			id: randomUUID(),
			identifier: `reset-password:${token}`,
			value: user.id,
			expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_SECONDS * 1000),
		},
	});

	const baseUrl = env.BETTER_AUTH_URL.replace(/\/$/, "");
	console.info(
		`[reset-link] ${user.email} — valid for ${RESET_TOKEN_TTL_SECONDS / 60} minutes:\n${baseUrl}/reset-password?token=${token}`,
	);
}

await main()
	.catch((error) => {
		logError("[reset-link] Failed:", error);
		process.exitCode = 1;
	})
	.finally(async () => {
		await prisma.$disconnect();
	});

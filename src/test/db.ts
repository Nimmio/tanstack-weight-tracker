import { prisma } from "#/db";

/**
 * Removes every row from the application tables. Use this in `beforeEach` for
 * integration tests so each test starts from an empty database.
 *
 * @returns A promise that resolves after all tables are empty.
 */
export async function resetDatabase() {
	await prisma.$transaction([
		prisma.rateLimit.deleteMany(),
		prisma.pendingUpload.deleteMany(),
		prisma.photo.deleteMany(),
		prisma.goal.deleteMany(),
		prisma.weightEntry.deleteMany(),
		prisma.measurement.deleteMany(),
		prisma.reminderSetting.deleteMany(),
		prisma.userSettings.deleteMany(),
		prisma.session.deleteMany(),
		prisma.account.deleteMany(),
		prisma.verification.deleteMany(),
		prisma.user.deleteMany(),
	]);
}

/**
 * Creates a user directly in the test database. Password hashing is not needed
 * because repository/server tests only care about the user ID.
 *
 * @param overrides - Optional values to override the generated user.
 * @returns The created user record.
 */
export async function createTestUser(
	overrides: { id?: string; name?: string; email?: string } = {},
) {
	return prisma.user.create({
		data: {
			id: overrides.id ?? crypto.randomUUID(),
			name: overrides.name ?? "Test User",
			email: overrides.email ?? `${crypto.randomUUID()}@example.com`,
			emailVerified: true,
		},
	});
}

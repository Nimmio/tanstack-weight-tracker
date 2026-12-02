import { AppError } from "#/lib/errors";
import { deleteAllUserObjects } from "#/lib/s3";
import { deleteUserAccount } from "./settings.repo";

/**
 * Deletes every S3 object for the user, then the user row. The S3 delete runs
 * first so a failure cannot orphan objects that can no longer be found.
 *
 * @param userId - The authenticated user's ID.
 * @throws AppError when the user row no longer exists.
 */
export async function deleteAccountForUser(userId: string): Promise<void> {
	await deleteAllUserObjects(userId);
	const deleted = await deleteUserAccount(userId);
	if (!deleted) {
		throw new AppError("Not found", "NOT_FOUND");
	}
}

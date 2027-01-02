import { Link } from "@tanstack/react-router";
import { isAppError } from "#/lib/errors";
import { m } from "#/paraglide/messages";

/**
 * Link to the login page, shown next to an error caused by an expired session.
 * It reloads the document, otherwise an open dialog would stay above the login
 * page.
 *
 * @param props.error - The caught error, or null.
 * @returns The link for an `UNAUTHORIZED` error, otherwise nothing.
 */
export function SignInLink({ error }: { error: unknown }) {
	if (!isAppError(error) || error.code !== "UNAUTHORIZED") return null;

	return (
		<Link
			to="/login"
			reloadDocument
			className="inline-flex min-h-10 items-center text-sm font-medium text-primary underline underline-offset-4"
		>
			{m.sign_in()}
		</Link>
	);
}

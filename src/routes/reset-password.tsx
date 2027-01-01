import { createFileRoute } from "@tanstack/react-router";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
} from "#/components/ui/card";
import { ResetPasswordForm } from "#/features/auth/components/ResetPasswordForm";
import { m } from "#/paraglide/messages";

type ResetPasswordSearch = {
	token: string | undefined;
};

export const Route = createFileRoute("/reset-password")({
	validateSearch: (search: Record<string, unknown>): ResetPasswordSearch => ({
		token: typeof search.token === "string" ? search.token : undefined,
	}),
	head: () => ({ meta: [{ title: m.title_reset_password() }] }),
	component: ResetPasswordPage,
});

/**
 * New-password screen reached from the emailed reset link.
 *
 * @returns The reset-password page.
 */
function ResetPasswordPage() {
	const { token } = Route.useSearch();

	return (
		<main
			id="main"
			tabIndex={-1}
			className="page-wrap flex min-h-[70vh] flex-col items-center justify-center px-4 py-12 focus:outline-none"
		>
			<Card className="w-full max-w-md">
				<CardHeader>
					<h1 className="leading-none font-semibold">
						{m.reset_password_title()}
					</h1>
					{token ? (
						<CardDescription>{m.reset_password_description()}</CardDescription>
					) : null}
				</CardHeader>
				<CardContent>
					<ResetPasswordForm token={token} />
				</CardContent>
			</Card>
		</main>
	);
}

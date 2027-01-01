import { createFileRoute } from "@tanstack/react-router";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
} from "#/components/ui/card";
import { ForgotPasswordForm } from "#/features/auth/components/ForgotPasswordForm";
import { getAuthConfig } from "#/features/auth/server/config";
import { m } from "#/paraglide/messages";

export const Route = createFileRoute("/forgot-password")({
	head: () => ({ meta: [{ title: m.title_forgot_password() }] }),
	loader: async () => {
		const { emailConfigured } = await getAuthConfig();
		return { emailEnabled: emailConfigured };
	},
	component: ForgotPasswordPage,
});

/**
 * Password-reset request screen.
 *
 * @returns The forgot-password page.
 */
function ForgotPasswordPage() {
	const { emailEnabled } = Route.useLoaderData();

	return (
		<main
			id="main"
			className="page-wrap flex min-h-[70vh] flex-col items-center justify-center px-4 py-12"
		>
			<Card className="w-full max-w-md">
				<CardHeader>
					<h1 className="leading-none font-semibold">
						{m.forgot_password_title()}
					</h1>
					<CardDescription>
						{emailEnabled
							? m.forgot_password_description()
							: m.forgot_password_unavailable_description()}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<ForgotPasswordForm emailEnabled={emailEnabled} />
				</CardContent>
			</Card>
		</main>
	);
}

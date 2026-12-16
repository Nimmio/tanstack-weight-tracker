import { createFileRoute } from "@tanstack/react-router";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { ForgotPasswordForm } from "#/features/auth/components/ForgotPasswordForm";
import { isEmailConfigured } from "#/lib/email";
import { m } from "#/paraglide/messages";

export const Route = createFileRoute("/forgot-password")({
	head: () => ({ meta: [{ title: "Reset password · Weight Tracker" }] }),
	loader: () => ({ emailEnabled: isEmailConfigured() }),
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
					<CardTitle>{m.forgot_password_title()}</CardTitle>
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

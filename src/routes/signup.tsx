import { createFileRoute } from "@tanstack/react-router";
import { AuthPreferences } from "#/components/AuthPreferences";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { env } from "#/env";
import { SignupForm } from "#/features/auth/components/SignupForm";
import { m } from "#/paraglide/messages";

export const Route = createFileRoute("/signup")({
	head: () => ({ meta: [{ title: "Create account · Weight Tracker" }] }),
	loader: () => ({ allowSignup: env.ALLOW_SIGNUP }),
	component: SignupPage,
});

/**
 * Account creation screen.
 *
 * @returns The signup page.
 */
function SignupPage() {
	const { allowSignup } = Route.useLoaderData();
	if (!allowSignup) {
		return (
			<main
				id="main"
				className="page-wrap flex min-h-[70vh] items-center justify-center px-4 py-12"
			>
				<Card className="w-full max-w-md">
					<CardHeader>
						<CardTitle>{m.signup_title()}</CardTitle>
						<CardDescription>{m.signup_disabled_description()}</CardDescription>
					</CardHeader>
				</Card>
			</main>
		);
	}

	return (
		<main
			id="main"
			className="page-wrap flex min-h-[70vh] flex-col items-center justify-center px-4 py-12"
		>
			<div className="mb-6 flex flex-col items-center gap-1 text-center">
				<div className="inline-flex items-center gap-2 text-base font-semibold text-foreground">
					<span className="brand-dot h-2 w-2 rounded-full" />
					{m.app_title()}
				</div>
				<p className="text-sm text-muted-foreground">
					{m.auth_brand_tagline()}
				</p>
			</div>
			<Card className="w-full max-w-md">
				<CardHeader>
					<CardTitle>{m.signup_title()}</CardTitle>
					<CardDescription>{m.signup_description()}</CardDescription>
				</CardHeader>
				<CardContent>
					<SignupForm />
				</CardContent>
			</Card>
			<div className="mt-4">
				<AuthPreferences />
			</div>
		</main>
	);
}

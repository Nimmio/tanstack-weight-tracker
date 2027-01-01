import { createFileRoute } from "@tanstack/react-router";
import { AuthPreferences } from "#/components/AuthPreferences";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
} from "#/components/ui/card";
import { SignupForm } from "#/features/auth/components/SignupForm";
import { getAuthConfig } from "#/features/auth/server/config";
import { m } from "#/paraglide/messages";

export const Route = createFileRoute("/signup")({
	head: () => ({ meta: [{ title: m.title_signup() }] }),
	loader: () => getAuthConfig(),
	component: SignupPage,
});

/**
 * Account creation screen.
 *
 * @returns The signup page.
 */
function SignupPage() {
	const { allowSignup, emailVerificationRequired } = Route.useLoaderData();
	if (!allowSignup) {
		return (
			<main
				id="main"
				tabIndex={-1}
				className="page-wrap flex min-h-[70vh] items-center justify-center px-4 py-12 focus:outline-none"
			>
				<Card className="w-full max-w-md">
					<CardHeader>
						<h1 className="leading-none font-semibold">{m.signup_title()}</h1>
						<CardDescription>{m.signup_disabled_description()}</CardDescription>
					</CardHeader>
				</Card>
			</main>
		);
	}

	return (
		<main
			id="main"
			tabIndex={-1}
			className="page-wrap flex min-h-[70vh] flex-col items-center justify-center px-4 py-12 focus:outline-none"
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
					<h1 className="leading-none font-semibold">{m.signup_title()}</h1>
					<CardDescription>{m.signup_description()}</CardDescription>
				</CardHeader>
				<CardContent>
					<SignupForm emailVerificationRequired={emailVerificationRequired} />
				</CardContent>
			</Card>
			<div className="mt-4">
				<AuthPreferences />
			</div>
		</main>
	);
}

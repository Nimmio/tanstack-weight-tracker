import { createFileRoute } from "@tanstack/react-router";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { SignupForm } from "#/features/auth/components/SignupForm";

export const Route = createFileRoute("/signup")({
	component: SignupPage,
});

/**
 * Account creation screen.
 *
 * @returns The signup page.
 */
function SignupPage() {
	return (
		<main className="page-wrap flex min-h-[70vh] items-center justify-center px-4 py-12">
			<Card className="w-full max-w-md">
				<CardHeader>
					<CardTitle>Create your account</CardTitle>
					<CardDescription>
						Track weight, photos, and goals in one private place.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<SignupForm />
				</CardContent>
			</Card>
		</main>
	);
}

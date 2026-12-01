import { createFileRoute } from "@tanstack/react-router";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { LoginForm } from "#/features/auth/components/LoginForm";

export const Route = createFileRoute("/login")({
	component: LoginPage,
});

/**
 * Sign-in screen.
 *
 * @returns The login page.
 */
function LoginPage() {
	return (
		<main className="page-wrap flex min-h-[70vh] items-center justify-center px-4 py-12">
			<Card className="w-full max-w-md">
				<CardHeader>
					<CardTitle>Welcome back</CardTitle>
					<CardDescription>
						Sign in to continue tracking your progress.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<LoginForm />
				</CardContent>
			</Card>
		</main>
	);
}

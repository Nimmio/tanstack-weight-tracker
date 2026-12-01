import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { authClient } from "#/lib/auth-client";
import { getFieldError } from "../errors";
import { loginSchema } from "../schemas";

/**
 * Email/password sign-in form. Clears cached user data before navigating to the
 * dashboard so a previous user's data can never be shown.
 *
 * @returns The login form.
 */
export function LoginForm() {
	const [serverError, setServerError] = useState<string | null>(null);
	const [ready, setReady] = useState(false);
	const router = useRouter();
	const queryClient = useQueryClient();

	useEffect(() => {
		setReady(true);
	}, []);

	const form = useForm({
		defaultValues: {
			email: "",
			password: "",
		},
		onSubmit: async ({ value }) => {
			setServerError(null);
			const { error } = await authClient.signIn.email({
				email: value.email,
				password: value.password,
			});

			if (error) {
				setServerError(error.message ?? "Unable to sign in");
				return;
			}

			queryClient.clear();
			await router.invalidate();
			await router.navigate({ to: "/" });
		},
	});

	return (
		<form
			noValidate
			className="space-y-4"
			onSubmit={(event) => {
				event.preventDefault();
				event.stopPropagation();
				void form.handleSubmit();
			}}
		>
			<form.Field
				name="email"
				validators={{
					onChange: loginSchema.shape.email,
					onBlur: loginSchema.shape.email,
					onSubmit: loginSchema.shape.email,
				}}
			>
				{(field) => {
					const error = getFieldError(field.state.meta.errors[0]);
					return (
						<div className="space-y-2">
							<Label htmlFor={field.name}>Email</Label>
							<Input
								id={field.name}
								name={field.name}
								type="email"
								autoComplete="email"
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(event) => field.handleChange(event.target.value)}
								aria-invalid={Boolean(error)}
								aria-describedby={error ? `${field.name}-error` : undefined}
							/>
							{error ? (
								<p
									id={`${field.name}-error`}
									className="text-sm text-destructive"
								>
									{error}
								</p>
							) : null}
						</div>
					);
				}}
			</form.Field>

			<form.Field
				name="password"
				validators={{
					onChange: loginSchema.shape.password,
					onBlur: loginSchema.shape.password,
					onSubmit: loginSchema.shape.password,
				}}
			>
				{(field) => {
					const error = getFieldError(field.state.meta.errors[0]);
					return (
						<div className="space-y-2">
							<Label htmlFor={field.name}>Password</Label>
							<Input
								id={field.name}
								name={field.name}
								type="password"
								autoComplete="current-password"
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(event) => field.handleChange(event.target.value)}
								aria-invalid={Boolean(error)}
								aria-describedby={error ? `${field.name}-error` : undefined}
							/>
							{error ? (
								<p
									id={`${field.name}-error`}
									className="text-sm text-destructive"
								>
									{error}
								</p>
							) : null}
						</div>
					);
				}}
			</form.Field>

			{serverError ? (
				<p role="alert" className="text-sm text-destructive">
					{serverError}
				</p>
			) : null}

			<form.Subscribe selector={(state) => state.isSubmitting}>
				{(isSubmitting) => (
					<Button
						type="submit"
						className="w-full"
						disabled={isSubmitting || !ready}
					>
						{isSubmitting ? "Signing in..." : "Sign in"}
					</Button>
				)}
			</form.Subscribe>

			<p className="text-center text-sm text-muted-foreground">
				No account yet?{" "}
				<Link to="/signup" className="font-medium underline">
					Create one
				</Link>
			</p>
		</form>
	);
}

import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { PasswordInput } from "#/components/ui/password-input";
import { updateSettings } from "#/features/settings/server/settings";
import { authClient } from "#/lib/auth-client";
import { takePendingUnit } from "#/lib/pending-unit";
import { m } from "#/paraglide/messages";
import { getFieldError } from "../errors";
import { loginSchema } from "../schemas";
import { mapLoginError } from "./auth-error";

type LoginFormProps = {
	/** Show the create-account link when registration is enabled. */
	allowSignup?: boolean;
};

/**
 * Email/password sign-in form. Clears cached user data before navigating to the
 * dashboard so a previous user's data can never be shown.
 *
 * @param props.allowSignup - Whether the sign-up route is enabled.
 * @returns The login form.
 */
export function LoginForm({ allowSignup = true }: LoginFormProps) {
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
			try {
				const { error } = await authClient.signIn.email({
					email: value.email,
					password: value.password,
				});

				if (error) {
					setServerError(mapLoginError(error));
					return;
				}
			} catch {
				setServerError(m.auth_error_network());
				return;
			}

			const pendingUnit = takePendingUnit();
			if (pendingUnit) {
				try {
					await updateSettings({ data: { weightUnit: pendingUnit } });
				} catch {
					// Keep the default unit if saving the preference fails.
				}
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
					onBlur: loginSchema.shape.email,
					onSubmit: loginSchema.shape.email,
				}}
			>
				{(field) => {
					const error = getFieldError(field.state.meta.errors[0]);
					return (
						<div className="space-y-2">
							<Label htmlFor={field.name}>{m.email()}</Label>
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
					// Typing should not flash validation errors; validate on blur and submit.
					onBlur: loginSchema.shape.password,
					onSubmit: loginSchema.shape.password,
				}}
			>
				{(field) => {
					const error = getFieldError(field.state.meta.errors[0]);
					return (
						<div className="space-y-2">
							<Label htmlFor={field.name}>{m.password()}</Label>
							<PasswordInput
								id={field.name}
								name={field.name}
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
				<p
					role="alert"
					className="flex items-start gap-2 text-sm text-destructive"
				>
					<TriangleAlert
						className="mt-0.5 size-4 shrink-0"
						aria-hidden="true"
					/>
					{serverError}
				</p>
			) : null}

			<form.Subscribe selector={(state) => state.isSubmitting}>
				{(isSubmitting) => (
					<Button
						type="submit"
						className="w-full"
						disabled={isSubmitting || !ready}
						aria-busy={isSubmitting || !ready}
					>
						{!ready ? m.loading() : isSubmitting ? m.signing_in() : m.sign_in()}
					</Button>
				)}
			</form.Subscribe>

			<p className="text-center text-sm">
				<Link to="/forgot-password" className="underline">
					{m.forgot_password()}
				</Link>
			</p>

			{allowSignup ? (
				<p className="text-center text-sm text-muted-foreground">
					{m.no_account()}{" "}
					<Link to="/signup" className="font-medium underline">
						{m.create_one()}
					</Link>
				</p>
			) : null}
		</form>
	);
}

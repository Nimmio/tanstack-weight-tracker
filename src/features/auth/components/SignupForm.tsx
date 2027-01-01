import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { PasswordInput } from "#/components/ui/password-input";
import { UnitToggle } from "#/features/settings/components/UnitToggle";
import type { WeightUnit } from "#/features/settings/schemas";
import { updateSettings } from "#/features/settings/server/settings";
import { authClient } from "#/lib/auth-client";
import { setPendingUnit } from "#/lib/pending-unit";
import { m } from "#/paraglide/messages";
import { getFieldError } from "../errors";
import { signupFormSchema, signupSchema } from "../schemas";
import { mapSignupError } from "./auth-error";

type SignupFormProps = {
	/** Whether the server requires clicking an email verification link. */
	emailVerificationRequired?: boolean;
};

/**
 * Email/password sign-up form. New accounts get default settings lazily on the
 * first settings read. When email verification is not required, the new account
 * is signed in immediately and taken to the dashboard.
 *
 * @param props.emailVerificationRequired - Whether email verification is needed.
 * @returns The signup form.
 */
export function SignupForm({
	emailVerificationRequired = true,
}: SignupFormProps) {
	const [serverError, setServerError] = useState<string | null>(null);
	const [weightUnit, setWeightUnit] = useState<WeightUnit>("KG");
	const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
	const [ready, setReady] = useState(false);
	const queryClient = useQueryClient();
	const router = useRouter();

	useEffect(() => {
		setReady(true);
	}, []);

	const form = useForm({
		defaultValues: {
			name: "",
			email: "",
			password: "",
			confirmPassword: "",
		},
		validators: {
			onSubmit: signupFormSchema,
		},
		onSubmit: async ({ value }) => {
			setServerError(null);
			try {
				const { error } = await authClient.signUp.email({
					name: value.name,
					email: value.email,
					password: value.password,
				});

				if (error) {
					setServerError(mapSignupError(error));
					return;
				}
			} catch {
				setServerError(m.auth_error_network());
				return;
			}

			if (!emailVerificationRequired) {
				try {
					await updateSettings({ data: { weightUnit } });
				} catch {
					// Keep the default unit if saving the preference fails.
				}
				queryClient.clear();
				await router.invalidate();
				await router.navigate({ to: "/" });
				return;
			}

			setPendingUnit(weightUnit);
			queryClient.clear();
			setSubmittedEmail(value.email);
		},
	});

	const fields = [
		{
			name: "name" as const,
			label: m.name(),
			type: "text",
			autoComplete: "name",
		},
		{
			name: "email" as const,
			label: m.email(),
			type: "email",
			autoComplete: "email",
		},
		{
			name: "password" as const,
			label: m.password(),
			type: "password",
			autoComplete: "new-password",
		},
		{
			name: "confirmPassword" as const,
			label: m.confirm_password(),
			type: "password",
			autoComplete: "new-password",
		},
	];

	if (submittedEmail) {
		return (
			<div className="space-y-4 text-center">
				<h1 className="text-xl font-semibold text-foreground">
					{m.check_email_title()}
				</h1>
				<p className="text-sm text-muted-foreground">
					{m.check_email_body({ email: submittedEmail })}
				</p>
				<Button asChild variant="outline" className="w-full">
					<Link to="/login">{m.sign_in()}</Link>
				</Button>
			</div>
		);
	}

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
			{fields.map((config) => {
				const isPasswordField =
					config.name === "password" || config.name === "confirmPassword";
				return (
					<form.Field
						key={config.name}
						name={config.name}
						validators={
							isPasswordField
								? {
										// Typing should not flash validation errors; validate on blur and submit.
										onBlur: signupSchema.shape[config.name],
										onSubmit: signupSchema.shape[config.name],
									}
								: {
										onChange: signupSchema.shape[config.name],
										onBlur: signupSchema.shape[config.name],
										onSubmit: signupSchema.shape[config.name],
									}
						}
					>
						{(field) => {
							const error = getFieldError(field.state.meta.errors[0]);
							const inputProps = {
								id: field.name,
								name: field.name,
								autoComplete: config.autoComplete,
								value: field.state.value,
								onBlur: field.handleBlur,
								onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
									field.handleChange(event.target.value),
								"aria-invalid": Boolean(error),
								"aria-describedby": error ? `${field.name}-error` : undefined,
							};
							return (
								<div className="space-y-2">
									<Label htmlFor={field.name}>{config.label}</Label>
									{config.name === "password" ||
									config.name === "confirmPassword" ? (
										<PasswordInput {...inputProps} autoFocus={false} />
									) : (
										<Input
											{...inputProps}
											type={config.type}
											autoFocus={config.name === "name"}
										/>
									)}
									{config.name === "password" ? (
										<p className="text-xs text-muted-foreground">
											{m.auth_password_rule()}
										</p>
									) : null}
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
				);
			})}

			<div className="space-y-2">
				<p className="text-sm font-medium">{m.preferred_unit()}</p>
				<UnitToggle value={weightUnit} onChange={setWeightUnit} />
				<p className="text-xs text-muted-foreground">{m.auth_unit_hint()}</p>
			</div>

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
						{!ready
							? m.loading()
							: isSubmitting
								? m.creating_account()
								: m.create_account()}
					</Button>
				)}
			</form.Subscribe>

			<p className="text-center text-sm text-muted-foreground">
				{m.have_account()}{" "}
				<Link to="/login" className="font-medium underline">
					{m.sign_in()}
				</Link>
			</p>
		</form>
	);
}

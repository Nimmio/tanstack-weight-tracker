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
import { m } from "#/paraglide/messages";
import { getFieldError } from "../errors";
import { signupSchema } from "../schemas";

/**
 * Email/password sign-up form. New accounts get default settings lazily on the
 * first settings read.
 *
 * @returns The signup form.
 */
export function SignupForm() {
	const [serverError, setServerError] = useState<string | null>(null);
	const [weightUnit, setWeightUnit] = useState<WeightUnit>("KG");
	const [ready, setReady] = useState(false);
	const router = useRouter();
	const queryClient = useQueryClient();

	useEffect(() => {
		setReady(true);
	}, []);

	const form = useForm({
		defaultValues: {
			name: "",
			email: "",
			password: "",
		},
		validators: {
			onSubmit: signupSchema,
		},
		onSubmit: async ({ value }) => {
			setServerError(null);
			const { error } = await authClient.signUp.email({
				name: value.name,
				email: value.email,
				password: value.password,
			});

			if (error) {
				setServerError(error.message ?? "Unable to create account");
				return;
			}

			try {
				await updateSettings({ data: { weightUnit } });
			} catch {
				// The account exists; keep the default unit if settings fail.
			}

			queryClient.clear();
			await router.invalidate();
			await router.navigate({ to: "/" });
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
	];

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
			{fields.map((config) => (
				<form.Field
					key={config.name}
					name={config.name}
					validators={{
						onChange: signupSchema.shape[config.name],
						onBlur: signupSchema.shape[config.name],
					}}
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
								{config.name === "password" ? (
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
			))}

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
					>
						{isSubmitting ? m.creating_account() : m.create_account()}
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

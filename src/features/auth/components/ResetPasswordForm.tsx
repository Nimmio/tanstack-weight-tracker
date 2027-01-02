import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import { PasswordInput } from "#/components/ui/password-input";
import { authClient } from "#/lib/auth-client";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { signupSchema } from "../schemas";
import { isInvalidResetToken, isRateLimitError } from "./auth-error";

type ResetPasswordFormProps = {
	token: string | undefined;
};

/**
 * Invalid-link notice with a way to request a fresh reset email.
 *
 * @returns The invalid-token state.
 */
function InvalidResetLink() {
	return (
		<div className="space-y-4">
			<p role="alert" className="text-sm text-destructive">
				{m.reset_password_error()}
			</p>
			<Button asChild variant="outline" className="w-full">
				<Link to="/forgot-password">{m.reset_password_request_new()}</Link>
			</Button>
			<Button asChild variant="ghost" className="w-full">
				<Link to="/login">{m.back_to_sign_in()}</Link>
			</Button>
		</div>
	);
}

/**
 * Sets a new password from a reset token. Without a usable token it shows the
 * invalid-link notice and a link to request a new reset email instead of the
 * form.
 *
 * @param props.token - The token from the reset link.
 * @returns The reset-password form.
 */
export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
	const [password, setPassword] = useState("");
	const [confirmation, setConfirmation] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [tokenRejected, setTokenRejected] = useState(false);
	const [success, setSuccess] = useState(false);
	const [submitting, setSubmitting] = useState(false);

	const submit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);

		if (!token) {
			return;
		}

		const parsed = signupSchema.shape.password.safeParse(password);
		if (!parsed.success) {
			setError(
				localizeValidationMessage(parsed.error.issues[0]?.message ?? ""),
			);
			return;
		}
		if (password !== confirmation) {
			setError(m.passwords_do_not_match());
			return;
		}

		setSubmitting(true);
		try {
			const result = await authClient.resetPassword({
				newPassword: parsed.data,
				token,
			});
			if (result.error) {
				if (isInvalidResetToken(result.error)) {
					setError(m.reset_password_error());
					setTokenRejected(true);
				} else if (result.error.code === "PASSWORD_COMPROMISED") {
					setError(m.password_compromised());
				} else if (isRateLimitError(result.error)) {
					setError(m.auth_error_too_many_requests());
				} else {
					setError(m.error_generic());
				}
				return;
			}
			setSuccess(true);
		} catch {
			setError(m.auth_error_network());
		} finally {
			setSubmitting(false);
		}
	};

	if (success) {
		return (
			<div className="space-y-4 text-center">
				<p className="text-sm text-muted-foreground">
					{m.reset_password_success()}
				</p>
				<Button asChild variant="outline" className="w-full">
					<Link to="/login">{m.back_to_sign_in()}</Link>
				</Button>
			</div>
		);
	}

	if (!token || tokenRejected) {
		return <InvalidResetLink />;
	}

	return (
		<form noValidate className="space-y-4" onSubmit={submit}>
			<div className="space-y-2">
				<Label htmlFor="new-password">{m.new_password()}</Label>
				<PasswordInput
					id="new-password"
					autoComplete="new-password"
					value={password}
					onChange={(event) => setPassword(event.target.value)}
					aria-invalid={Boolean(error)}
					aria-describedby={error ? "reset-password-error" : undefined}
				/>
				<p className="text-xs text-muted-foreground">
					{m.auth_password_rule()}
				</p>
			</div>

			<div className="space-y-2">
				<Label htmlFor="confirm-password">{m.confirm_password()}</Label>
				<PasswordInput
					id="confirm-password"
					autoComplete="new-password"
					value={confirmation}
					onChange={(event) => setConfirmation(event.target.value)}
					aria-invalid={Boolean(error)}
					aria-describedby={error ? "reset-password-error" : undefined}
				/>
			</div>

			{error ? (
				<p
					id="reset-password-error"
					className="text-sm text-destructive"
					role="alert"
				>
					{error}
				</p>
			) : null}

			<Button type="submit" className="w-full" disabled={submitting}>
				{submitting ? m.saving() : m.reset_password()}
			</Button>

			<p className="text-center text-sm text-muted-foreground">
				<Link to="/login" className="underline">
					{m.back_to_sign_in()}
				</Link>
			</p>
		</form>
	);
}

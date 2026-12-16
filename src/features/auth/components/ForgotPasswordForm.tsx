import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { authClient } from "#/lib/auth-client";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { loginSchema } from "../schemas";

type ForgotPasswordFormProps = {
	/** Whether the server has an outbound email provider configured. */
	emailEnabled?: boolean;
};

/**
 * Requests a password-reset link. The confirmation is always the same so the
 * form does not reveal whether an account exists. When email delivery is not
 * configured, it instead explains how an administrator can generate a link.
 *
 * @param props.emailEnabled - Whether reset emails can be delivered.
 * @returns The forgot-password form.
 */
export function ForgotPasswordForm({
	emailEnabled = true,
}: ForgotPasswordFormProps) {
	const [email, setEmail] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [sent, setSent] = useState(false);
	const [submitting, setSubmitting] = useState(false);

	const submit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);

		const parsed = loginSchema.shape.email.safeParse(email);
		if (!parsed.success) {
			setError(
				localizeValidationMessage(parsed.error.issues[0]?.message ?? ""),
			);
			return;
		}

		setSubmitting(true);
		try {
			await authClient.requestPasswordReset({
				email: parsed.data,
				redirectTo: `${window.location.origin}/reset-password`,
			});
		} catch {
			// Show the same confirmation even when the request fails.
		} finally {
			setSubmitting(false);
			setSent(true);
		}
	};

	if (!emailEnabled) {
		return (
			<div className="space-y-4">
				<output className="block rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground">
					{m.email_not_configured()}
				</output>
				<Button asChild variant="outline" className="w-full">
					<Link to="/login">{m.back_to_sign_in()}</Link>
				</Button>
			</div>
		);
	}

	if (sent) {
		return (
			<div className="space-y-4 text-center">
				<p className="text-sm text-muted-foreground">{m.reset_link_sent()}</p>
				<Button asChild variant="outline" className="w-full">
					<Link to="/login">{m.back_to_sign_in()}</Link>
				</Button>
			</div>
		);
	}

	return (
		<form noValidate className="space-y-4" onSubmit={submit}>
			<div className="space-y-2">
				<Label htmlFor="forgot-email">{m.email()}</Label>
				<Input
					id="forgot-email"
					type="email"
					autoComplete="email"
					autoFocus
					value={email}
					onChange={(event) => setEmail(event.target.value)}
					aria-invalid={Boolean(error)}
					aria-describedby={error ? "forgot-email-error" : undefined}
				/>
				{error ? (
					<p id="forgot-email-error" className="text-sm text-destructive">
						{error}
					</p>
				) : null}
			</div>

			<Button type="submit" className="w-full" disabled={submitting}>
				{submitting ? m.sending() : m.send_reset_link()}
			</Button>

			<p className="text-center text-sm text-muted-foreground">
				<Link to="/login" className="underline">
					{m.back_to_sign_in()}
				</Link>
			</p>
		</form>
	);
}

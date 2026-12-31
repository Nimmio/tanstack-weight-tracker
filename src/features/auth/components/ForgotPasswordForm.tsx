import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { authClient } from "#/lib/auth-client";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { loginSchema } from "../schemas";
import { isRateLimitError } from "./auth-error";

type ForgotPasswordFormProps = {
	/** Whether the server has an outbound email provider configured. */
	emailEnabled?: boolean;
};

/**
 * Requests a password-reset link. The confirmation is always the same so the
 * form does not reveal whether an account exists. Network and rate-limit
 * failures are shown explicitly because they are not account information.
 * When email delivery is not configured, it instead explains how an
 * administrator can generate a link.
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

	const validateEmail = (value: string): string | null => {
		const parsed = loginSchema.shape.email.safeParse(value);
		return parsed.success
			? null
			: localizeValidationMessage(parsed.error.issues[0]?.message ?? "");
	};

	const send = async () => {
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
			const result = await authClient.requestPasswordReset({
				email: parsed.data,
				redirectTo: `${window.location.origin}/reset-password`,
			});
			if (result.error && isRateLimitError(result.error)) {
				setSent(false);
				setError(m.auth_error_too_many_requests());
				return;
			}
			// Other server errors keep the neutral confirmation to avoid
			// revealing whether an account exists.
			setSent(true);
		} catch {
			setSent(false);
			setError(m.auth_error_network());
		} finally {
			setSubmitting(false);
		}
	};

	const submit = (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		void send();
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
				<Button
					type="button"
					variant="outline"
					className="w-full"
					disabled={submitting}
					onClick={() => void send()}
				>
					{submitting ? m.sending() : m.resend()}
				</Button>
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
					value={email}
					onChange={(event) => setEmail(event.target.value)}
					onBlur={() => {
						if (email.trim()) {
							setError(validateEmail(email));
						}
					}}
					aria-invalid={Boolean(error)}
					aria-describedby={error ? "forgot-email-error" : undefined}
				/>
				{error ? (
					<p
						id="forgot-email-error"
						role="alert"
						className="text-sm text-destructive"
					>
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

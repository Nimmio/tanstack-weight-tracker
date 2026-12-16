import { useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { PasswordInput } from "#/components/ui/password-input";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { changeEmailSchema } from "../schemas";
import { requestEmailChange } from "../server/account";

type ChangeEmailFormProps = {
	/** Whether outbound email is configured on this server. */
	emailConfigured: boolean;
};

/**
 * Requests an email change by sending a confirmation link to the new address.
 * The old email remains active until that link is confirmed.
 *
 * @param props.emailConfigured - Whether the server can send email.
 * @returns The change-email form or an unavailable notice.
 */
export function ChangeEmailForm({ emailConfigured }: ChangeEmailFormProps) {
	const [newEmail, setNewEmail] = useState("");
	const [currentPassword, setCurrentPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [sent, setSent] = useState(false);
	const [saving, setSaving] = useState(false);

	if (!emailConfigured) {
		return (
			<p className="rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground">
				{m.change_email_not_configured()}
			</p>
		);
	}

	const submit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);
		setSent(false);

		const parsed = changeEmailSchema.safeParse({
			newEmail,
			currentPassword,
		});
		if (!parsed.success) {
			setError(
				localizeValidationMessage(
					parsed.error.issues[0]?.message ?? m.change_email_error(),
				),
			);
			return;
		}

		setSaving(true);
		try {
			await requestEmailChange({ data: parsed.data });
			setNewEmail("");
			setCurrentPassword("");
			setSent(true);
		} catch (caught) {
			setError(
				localizeValidationMessage(
					caught instanceof Error ? caught.message : m.change_email_error(),
				),
			);
		} finally {
			setSaving(false);
		}
	};

	return (
		<form className="space-y-4" onSubmit={submit} noValidate>
			<p className="text-sm text-muted-foreground">
				{m.change_email_description()}
			</p>
			<div className="space-y-2">
				<Label htmlFor="change-new-email">{m.new_email()}</Label>
				<Input
					id="change-new-email"
					type="email"
					autoComplete="email"
					value={newEmail}
					onChange={(event) => setNewEmail(event.target.value)}
				/>
			</div>
			<div className="space-y-2">
				<Label htmlFor="change-email-password">{m.current_password()}</Label>
				<PasswordInput
					id="change-email-password"
					autoComplete="current-password"
					value={currentPassword}
					onChange={(event) => setCurrentPassword(event.target.value)}
				/>
			</div>
			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}
			{sent ? (
				<output className="block text-sm text-muted-foreground">
					{m.change_email_sent()}
				</output>
			) : null}
			<Button type="submit" disabled={saving}>
				{saving ? m.sending() : m.send_confirmation()}
			</Button>
		</form>
	);
}

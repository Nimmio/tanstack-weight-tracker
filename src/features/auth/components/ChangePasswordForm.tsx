import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import { PasswordInput } from "#/components/ui/password-input";
import { Switch } from "#/components/ui/switch";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { changePasswordSchema } from "../schemas";
import { changePassword } from "../server/account";

/**
 * Change-password form. Requires the current password and optionally signs out
 * all other sessions after the change.
 *
 * @returns The change-password form.
 */
export function ChangePasswordForm() {
	const [currentPassword, setCurrentPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [revokeOtherSessions, setRevokeOtherSessions] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);

	const submit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);

		if (newPassword !== confirmPassword) {
			setError(m.passwords_do_not_match());
			return;
		}
		const parsed = changePasswordSchema.safeParse({
			currentPassword,
			newPassword,
			revokeOtherSessions,
		});
		if (!parsed.success) {
			setError(
				localizeValidationMessage(
					parsed.error.issues[0]?.message ?? m.change_password_error(),
				),
			);
			return;
		}

		setSaving(true);
		try {
			await changePassword({ data: parsed.data });
			setCurrentPassword("");
			setNewPassword("");
			setConfirmPassword("");
			setRevokeOtherSessions(false);
			toast.success(m.password_updated());
		} catch (caught) {
			setError(
				localizeValidationMessage(
					caught instanceof Error ? caught.message : m.change_password_error(),
				),
			);
		} finally {
			setSaving(false);
		}
	};

	return (
		<form className="space-y-4" onSubmit={submit} noValidate>
			<p className="text-sm text-muted-foreground">
				{m.change_password_description()}
			</p>
			<div className="space-y-2">
				<Label htmlFor="change-current-password">{m.current_password()}</Label>
				<PasswordInput
					id="change-current-password"
					autoComplete="current-password"
					value={currentPassword}
					onChange={(event) => setCurrentPassword(event.target.value)}
				/>
			</div>
			<div className="space-y-2">
				<Label htmlFor="change-new-password">{m.new_password()}</Label>
				<PasswordInput
					id="change-new-password"
					autoComplete="new-password"
					value={newPassword}
					onChange={(event) => setNewPassword(event.target.value)}
				/>
			</div>
			<div className="space-y-2">
				<Label htmlFor="change-confirm-password">{m.confirm_password()}</Label>
				<PasswordInput
					id="change-confirm-password"
					autoComplete="new-password"
					value={confirmPassword}
					onChange={(event) => setConfirmPassword(event.target.value)}
				/>
			</div>
			<label
				htmlFor="revoke-other-sessions"
				className="flex min-h-10 cursor-pointer items-center gap-2 text-sm"
			>
				<Switch
					id="revoke-other-sessions"
					checked={revokeOtherSessions}
					onCheckedChange={setRevokeOtherSessions}
				/>
				{m.revoke_other_sessions()}
			</label>
			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}
			<Button type="submit" disabled={saving}>
				{saving ? m.saving() : m.change_password_title()}
			</Button>
		</form>
	);
}

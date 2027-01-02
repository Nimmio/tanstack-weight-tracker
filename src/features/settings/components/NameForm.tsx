import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { authClient } from "#/lib/auth-client";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { nameSchema } from "../schemas";

type NameFormProps = {
	initialName?: string;
};

/**
 * Account display-name form with trimmed validation and a pending state.
 *
 * @param props.initialName - The current account name.
 * @returns The name form.
 */
export function NameForm({ initialName = "" }: NameFormProps) {
	const [name, setName] = useState(initialName);
	const [error, setError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);

	const saveName = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);

		const parsed = nameSchema.safeParse(name);
		if (!parsed.success) {
			setError(
				localizeValidationMessage(
					parsed.error.issues[0]?.message ?? m.name_required(),
				),
			);
			return;
		}

		setSaving(true);
		try {
			// The client reports HTTP errors in the result and throws network errors.
			const { error: saveError } = await authClient.updateUser({
				name: parsed.data,
			});
			if (saveError) throw saveError;
			setName(parsed.data);
			toast.success(m.saved());
		} catch {
			toast.error(m.unable_save());
		} finally {
			setSaving(false);
		}
	};

	return (
		<form className="space-y-2" onSubmit={saveName} noValidate>
			<div className="flex flex-wrap items-end gap-2">
				<div className="min-w-48 flex-1 space-y-2">
					<Label htmlFor="settings-name">{m.account_name()}</Label>
					<Input
						id="settings-name"
						value={name}
						onChange={(event) => {
							setName(event.target.value);
							if (error) {
								setError(null);
							}
						}}
						aria-invalid={Boolean(error)}
						aria-describedby={error ? "settings-name-error" : undefined}
					/>
				</div>
				<Button type="submit" disabled={saving}>
					{saving ? m.saving() : m.save()}
				</Button>
			</div>
			{error ? (
				<p
					id="settings-name-error"
					role="alert"
					className="text-sm text-destructive"
				>
					{error}
				</p>
			) : null}
		</form>
	);
}

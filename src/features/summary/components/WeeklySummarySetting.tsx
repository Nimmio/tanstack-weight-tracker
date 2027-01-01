import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { Switch } from "#/components/ui/switch";
import { useUpdateWeeklySummary } from "#/features/settings/queries";
import { m } from "#/paraglide/messages";

type WeeklySummarySettingProps = {
	/** Saved opt-in state. */
	initialEnabled: boolean;
	/** Whether outbound email is configured on this server. */
	emailConfigured: boolean;
};

/**
 * Opt-in switch for weekly summary emails, off by default.
 *
 * @param props.initialEnabled - Current opt-in state.
 * @param props.emailConfigured - Whether the server can send email.
 * @returns The weekly summary settings card.
 */
export function WeeklySummarySetting({
	initialEnabled,
	emailConfigured,
}: WeeklySummarySettingProps) {
	const mutation = useUpdateWeeklySummary();
	const [enabled, setEnabled] = useState(initialEnabled);

	useEffect(() => {
		setEnabled(initialEnabled);
	}, [initialEnabled]);

	// Best effort: a missing browser timezone must not block saving the opt-in.
	let browserTimezone: string | undefined;
	try {
		browserTimezone =
			Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
	} catch {
		browserTimezone = undefined;
	}

	const toggle = async (checked: boolean) => {
		setEnabled(checked);
		try {
			await mutation.mutateAsync({
				weeklySummary: checked,
				...(browserTimezone ? { timezone: browserTimezone } : {}),
			});
			toast.success(m.saved());
		} catch {
			setEnabled(!checked);
			toast.error(m.unable_save());
		}
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">
					{m.weekly_summary_setting_title()}
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-3">
				<p className="text-sm text-muted-foreground">
					{m.weekly_summary_description()}
				</p>
				<p className="text-xs text-muted-foreground">
					{m.weekly_summary_timezone_hint({
						timezone: browserTimezone ?? "UTC",
					})}
				</p>
				{!emailConfigured ? (
					<p className="rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground">
						{m.weekly_summary_email_not_configured()}
					</p>
				) : null}
				<label
					htmlFor="weekly-summary-enabled"
					className={`flex min-h-10 items-center gap-2 text-sm font-medium ${
						emailConfigured ? "cursor-pointer" : "cursor-not-allowed"
					}`}
				>
					<Switch
						id="weekly-summary-enabled"
						checked={enabled}
						onCheckedChange={(checked) => {
							void toggle(checked);
						}}
						disabled={mutation.isPending || !emailConfigured}
					/>
					{m.weekly_summary_label()}
				</label>
			</CardContent>
		</Card>
	);
}

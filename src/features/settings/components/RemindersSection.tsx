import { ReminderSettingsCard } from "#/features/reminders/components/ReminderSettingsCard";
import { WeeklySummarySetting } from "#/features/summary/components/WeeklySummarySetting";
import { m } from "#/paraglide/messages";
import { SettingsSection } from "./SettingsSection";

type RemindersSectionProps = {
	/** Whether outbound email is configured on this server. */
	emailConfigured: boolean;
	/** Saved weekly summary opt-in state. */
	weeklySummaryEnabled: boolean;
};

/**
 * Reminders section: daily reminder emails and the weekly summary opt-in.
 * Without a mail server it only says that these are unavailable.
 *
 * @param props.emailConfigured - Whether the server can send email.
 * @param props.weeklySummaryEnabled - Saved weekly summary state.
 * @returns The reminders settings section.
 */
export function RemindersSection({
	emailConfigured,
	weeklySummaryEnabled,
}: RemindersSectionProps) {
	return (
		<SettingsSection
			id="reminders"
			title={m.settings_reminders_title()}
			description={
				emailConfigured
					? m.settings_reminders_description()
					: m.email_unavailable()
			}
		>
			{emailConfigured ? (
				<>
					<ReminderSettingsCard />
					<WeeklySummarySetting initialEnabled={weeklySummaryEnabled} />
				</>
			) : null}
		</SettingsSection>
	);
}

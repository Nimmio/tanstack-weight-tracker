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
			description={m.settings_reminders_description()}
		>
			<ReminderSettingsCard emailConfigured={emailConfigured} />
			<WeeklySummarySetting
				initialEnabled={weeklySummaryEnabled}
				emailConfigured={emailConfigured}
			/>
		</SettingsSection>
	);
}

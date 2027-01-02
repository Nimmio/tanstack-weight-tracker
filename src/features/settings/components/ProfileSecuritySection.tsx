import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { ActiveSessionsCard } from "#/features/auth/components/ActiveSessionsCard";
import { ChangeEmailForm } from "#/features/auth/components/ChangeEmailForm";
import { ChangePasswordForm } from "#/features/auth/components/ChangePasswordForm";
import { m } from "#/paraglide/messages";
import { NameForm } from "./NameForm";
import { SettingsDisclosure } from "./SettingsDisclosure";
import { SettingsSection } from "./SettingsSection";

type ProfileSecuritySectionProps = {
	/** Current account display name. */
	userName: string;
	/** Whether outbound email is configured on this server. */
	emailConfigured: boolean;
};

/**
 * Profile and security section: display name, email address, password, and
 * active sessions.
 *
 * @param props.userName - Current account name.
 * @param props.emailConfigured - Hides the email card without a mail server.
 * @returns The profile settings section.
 */
export function ProfileSecuritySection({
	userName,
	emailConfigured,
}: ProfileSecuritySectionProps) {
	return (
		<SettingsSection
			id="profile"
			title={m.settings_profile_title()}
			description={m.settings_profile_description()}
		>
			<Card>
				<CardContent>
					<NameForm initialName={userName} />
				</CardContent>
			</Card>

			{emailConfigured ? (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">
							{m.change_email_title()}
						</CardTitle>
					</CardHeader>
					<CardContent>
						<ChangeEmailForm emailConfigured />
					</CardContent>
				</Card>
			) : null}

			<SettingsDisclosure title={m.change_password_title()}>
				<ChangePasswordForm />
			</SettingsDisclosure>

			<SettingsDisclosure title={m.active_sessions_title()}>
				<ActiveSessionsCard />
			</SettingsDisclosure>
		</SettingsSection>
	);
}

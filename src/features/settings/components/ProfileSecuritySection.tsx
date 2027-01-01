import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { ActiveSessionsCard } from "#/features/auth/components/ActiveSessionsCard";
import { ChangeEmailForm } from "#/features/auth/components/ChangeEmailForm";
import { ChangePasswordForm } from "#/features/auth/components/ChangePasswordForm";
import { m } from "#/paraglide/messages";
import { NameForm } from "./NameForm";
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
 * @param props.emailConfigured - Whether email changes are available.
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
				<CardHeader>
					<CardTitle className="text-base">{m.account_name()}</CardTitle>
				</CardHeader>
				<CardContent>
					<NameForm initialName={userName} />
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.change_email_title()}</CardTitle>
				</CardHeader>
				<CardContent>
					<ChangeEmailForm emailConfigured={emailConfigured} />
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">
						{m.change_password_title()}
					</CardTitle>
				</CardHeader>
				<CardContent>
					<ChangePasswordForm />
				</CardContent>
			</Card>

			<ActiveSessionsCard />
		</SettingsSection>
	);
}

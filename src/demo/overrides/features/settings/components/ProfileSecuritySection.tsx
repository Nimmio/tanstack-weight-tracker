import { Card, CardContent } from "#/components/ui/card";
import { NameForm } from "#/features/settings/components/NameForm";
import type * as real from "#/features/settings/components/ProfileSecuritySection";
import { SettingsSection } from "#/features/settings/components/SettingsSection";
import { m } from "#/paraglide/messages";

/** Profile section with only the name, the one part that works without a server. */
export const ProfileSecuritySection: typeof real.ProfileSecuritySection = ({
	userName,
}) => (
	<SettingsSection
		id="profile"
		title={m.demo_settings_profile_title()}
		description={m.demo_settings_profile_description()}
	>
		<Card>
			<CardContent>
				<NameForm initialName={userName} />
			</CardContent>
		</Card>
	</SettingsSection>
);

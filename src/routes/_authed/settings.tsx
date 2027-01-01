import { createFileRoute } from "@tanstack/react-router";
import { getAuthConfig } from "#/features/auth/server/config";
import { AppearanceSection } from "#/features/settings/components/AppearanceSection";
import { DataAccountSection } from "#/features/settings/components/DataAccountSection";
import { ProfileSecuritySection } from "#/features/settings/components/ProfileSecuritySection";
import { RemindersSection } from "#/features/settings/components/RemindersSection";
import { SectionsSection } from "#/features/settings/components/SectionsSection";
import { useSettings } from "#/features/settings/queries";
import { authClient } from "#/lib/auth-client";
import { m } from "#/paraglide/messages";

export const Route = createFileRoute("/_authed/settings")({
	head: () => ({ meta: [{ title: m.title_settings() }] }),
	loader: () => getAuthConfig(),
	component: SettingsPage,
});

/**
 * Settings page composed of titled sections: appearance, optional parts, reminders,
 * profile, and data. All behavior lives inside the section components.
 *
 * @returns The settings page.
 */
function SettingsPage() {
	const { emailConfigured } = Route.useLoaderData();
	const { user } = Route.useRouteContext();
	const { data: session } = authClient.useSession();
	const settings = useSettings();

	return (
		<main
			id="main"
			className="page-wrap max-w-2xl space-y-10 pt-6 sm:pt-8 pb-8"
		>
			<h1 className="display-title text-3xl font-bold text-foreground">
				{m.settings()}
			</h1>

			<AppearanceSection />

			<SectionsSection />

			<RemindersSection
				emailConfigured={emailConfigured}
				weeklySummaryEnabled={settings.data?.weeklySummary ?? false}
			/>

			<ProfileSecuritySection
				// The client session is still unknown when the page is opened directly.
				userName={session?.user.name ?? user.name}
				emailConfigured={emailConfigured}
			/>

			<DataAccountSection />
		</main>
	);
}

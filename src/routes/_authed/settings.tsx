import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { Label } from "#/components/ui/label";
import { PasswordInput } from "#/components/ui/password-input";
import { ActiveSessionsCard } from "#/features/auth/components/ActiveSessionsCard";
import { ChangeEmailForm } from "#/features/auth/components/ChangeEmailForm";
import { ChangePasswordForm } from "#/features/auth/components/ChangePasswordForm";
import { getAuthConfig } from "#/features/auth/server/config";
import { downloadExportZip } from "#/features/export/download";
import { ReminderSettingsCard } from "#/features/reminders/components/ReminderSettingsCard";
import { HeightForm } from "#/features/settings/components/HeightForm";
import { NameForm } from "#/features/settings/components/NameForm";
import { UnitToggle } from "#/features/settings/components/UnitToggle";
import {
	useSettings,
	useUpdateWeightUnit,
	useWeightUnit,
} from "#/features/settings/queries";
import { deleteAccount } from "#/features/settings/server/account";
import { WeeklySummarySetting } from "#/features/summary/components/WeeklySummarySetting";
import { useWeights } from "#/features/weights/queries";
import { authClient } from "#/lib/auth-client";
import { downloadCsv } from "#/lib/csv";
import { getInitialMode, setThemeMode, type ThemeMode } from "#/lib/theme";
import { toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { getLocale, setLocale } from "#/paraglide/runtime";

export const Route = createFileRoute("/_authed/settings")({
	head: () => ({ meta: [{ title: m.title_settings() }] }),
	loader: () => getAuthConfig(),
	component: SettingsPage,
});

const THEMES: Array<{ value: ThemeMode; label: () => string }> = [
	{ value: "auto", label: m.theme_system },
	{ value: "light", label: m.theme_light },
	{ value: "dark", label: m.theme_dark },
];

/**
 * Account preferences and data export.
 *
 * @returns The settings page.
 */
function SettingsPage() {
	const { emailConfigured } = Route.useLoaderData();
	const { data: session } = authClient.useSession();
	const weightsQuery = useWeights();
	const entries = weightsQuery.data ?? [];
	const settings = useSettings();
	const unit = useWeightUnit();
	const updateUnit = useUpdateWeightUnit();
	const queryClient = useQueryClient();
	const router = useRouter();
	const [mode, setMode] = useState<ThemeMode>("auto");
	const [deleteOpen, setDeleteOpen] = useState(false);
	const [deletePassword, setDeletePassword] = useState("");
	const [deleting, setDeleting] = useState(false);
	const [exportingZip, setExportingZip] = useState(false);

	useEffect(() => {
		setMode(getInitialMode());
	}, []);

	const exportData = () => {
		const header = ["date", `weight (${unitSymbol(unit)})`, "note"];
		const rows = entries.map((entry) => [
			entry.date,
			String(toDisplay(entry.weightKg, unit)),
			entry.note ?? "",
		]);
		downloadCsv("weight-tracker-data.csv", [header, ...rows]);
	};

	const exportZip = async () => {
		setExportingZip(true);
		try {
			await downloadExportZip();
		} catch {
			toast.error(m.export_failed());
		} finally {
			setExportingZip(false);
		}
	};

	const confirmDelete = async (event: React.MouseEvent<HTMLButtonElement>) => {
		event.preventDefault();
		if (!deletePassword) return;

		setDeleting(true);
		try {
			await deleteAccount({ data: { password: deletePassword } });
			queryClient.clear();
			setDeleteOpen(false);
			await router.invalidate();
			await router.navigate({ to: "/login" });
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : m.delete_account_error(),
			);
		} finally {
			setDeleting(false);
		}
	};

	return (
		<main id="main" className="page-wrap max-w-2xl space-y-6 px-4 pt-10 pb-8">
			<h1 className="display-title text-3xl font-bold text-foreground">
				{m.settings()}
			</h1>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.account_name()}</CardTitle>
				</CardHeader>
				<CardContent>
					<NameForm initialName={session?.user.name ?? ""} />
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

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.change_email_title()}</CardTitle>
				</CardHeader>
				<CardContent>
					<ChangeEmailForm emailConfigured={emailConfigured} />
				</CardContent>
			</Card>

			<ActiveSessionsCard />

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.units()}</CardTitle>
				</CardHeader>
				<CardContent>
					<UnitToggle
						value={unit}
						onChange={(next) => updateUnit.mutate({ weightUnit: next })}
						disabled={updateUnit.isPending}
					/>
				</CardContent>
			</Card>

			<ReminderSettingsCard emailConfigured={emailConfigured} />

			<WeeklySummarySetting
				initialEnabled={settings.data?.weeklySummary ?? false}
				emailConfigured={emailConfigured}
			/>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.height_label()}</CardTitle>
				</CardHeader>
				<CardContent>
					<HeightForm
						initialHeightCm={settings.data?.heightCm ?? null}
						unit={unit}
					/>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.language()}</CardTitle>
				</CardHeader>
				<CardContent className="flex gap-2">
					<Button
						type="button"
						variant={getLocale() === "en" ? "default" : "outline"}
						size="sm"
						onClick={() => {
							void Promise.resolve(setLocale("en")).then(() =>
								toast.success(m.saved()),
							);
						}}
					>
						{m.english()}
					</Button>
					<Button
						type="button"
						variant={getLocale() === "de" ? "default" : "outline"}
						size="sm"
						onClick={() => {
							void Promise.resolve(setLocale("de")).then(() =>
								toast.success(m.saved()),
							);
						}}
					>
						{m.deutsch()}
					</Button>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.theme()}</CardTitle>
				</CardHeader>
				<CardContent className="flex flex-wrap gap-2">
					{THEMES.map((theme) => (
						<Button
							key={theme.value}
							type="button"
							variant={mode === theme.value ? "default" : "outline"}
							size="sm"
							onClick={() => {
								setMode(theme.value);
								setThemeMode(theme.value);
								toast.success(m.saved());
							}}
						>
							{theme.label()}
						</Button>
					))}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.export_data()}</CardTitle>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="space-y-2">
						<p className="text-sm text-muted-foreground">
							{m.export_weights_csv_description()}
						</p>
						<Button
							type="button"
							variant="outline"
							onClick={exportData}
							disabled={weightsQuery.isLoading || entries.length === 0}
						>
							<Download className="size-4" aria-hidden="true" />
							{m.export_weights_csv()}
						</Button>
					</div>
					<div className="space-y-2">
						<p className="text-sm text-muted-foreground">
							{m.export_all_data_description()}
						</p>
						<Button
							type="button"
							variant="outline"
							onClick={() => void exportZip()}
							disabled={exportingZip}
						>
							<Download className="size-4" aria-hidden="true" />
							{m.export_all_data()}
						</Button>
					</div>
				</CardContent>
			</Card>

			<Card className="border-destructive/40">
				<CardHeader>
					<CardTitle className="text-base text-destructive">
						{m.danger_zone()}
					</CardTitle>
				</CardHeader>
				<CardContent className="space-y-3">
					<p className="text-sm text-muted-foreground">
						{m.delete_account_description()}
					</p>
					<AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
						<AlertDialogTrigger asChild>
							<Button type="button" variant="destructive">
								{m.delete_account()}
							</Button>
						</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>{m.delete_account()}</AlertDialogTitle>
								<AlertDialogDescription>
									{m.delete_account_description()}
								</AlertDialogDescription>
							</AlertDialogHeader>
							<div className="space-y-2">
								<Label htmlFor="delete-account-password">
									{m.delete_account_password()}
								</Label>
								<PasswordInput
									id="delete-account-password"
									autoComplete="current-password"
									value={deletePassword}
									onChange={(event) => setDeletePassword(event.target.value)}
								/>
							</div>
							<AlertDialogFooter>
								<AlertDialogCancel disabled={deleting}>
									{m.cancel()}
								</AlertDialogCancel>
								<AlertDialogAction
									variant="destructive"
									disabled={deleting || !deletePassword}
									onClick={confirmDelete}
								>
									{deleting ? m.deleting() : m.delete_account_confirm()}
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</CardContent>
			</Card>
		</main>
	);
}

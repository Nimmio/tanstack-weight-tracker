import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Download, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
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
import { RestoreButton } from "#/features/export/components/RestoreButton";
import { downloadExportZip } from "#/features/export/download";
import { useWeightUnit } from "#/features/settings/queries";
import { deleteAccount } from "#/features/settings/server/account";
import { useWeights } from "#/features/weights/queries";
import { isAppError } from "#/lib/errors";
import { toSafeErrorMessage } from "#/lib/safe-errors";
import { downloadWeightCsv } from "#/lib/weight-csv";
import { m } from "#/paraglide/messages";
import { SettingsSection } from "./SettingsSection";

const DELETED_ITEMS = [
	{ key: "weights", label: m.delete_account_item_weights },
	{ key: "photos", label: m.delete_account_item_photos },
	{ key: "measurements", label: m.delete_account_item_measurements },
	{ key: "goals", label: m.delete_account_item_goals },
];

/**
 * Data and account section: export actions and the confirmed account deletion.
 * ZIP is the primary export action; CSV exports the stable, re-importable
 * weight format. The delete dialog spells out exactly what is removed.
 *
 * @returns The data and account settings section.
 */
export function DataAccountSection() {
	const weights = useWeights();
	const entries = weights.data ?? [];
	const unit = useWeightUnit();
	const queryClient = useQueryClient();
	const router = useRouter();
	const [deleteOpen, setDeleteOpen] = useState(false);
	const [deletePassword, setDeletePassword] = useState("");
	const [deleting, setDeleting] = useState(false);
	const [passwordError, setPasswordError] = useState<string | null>(null);
	const passwordRef = useRef<HTMLInputElement>(null);
	const [exportingZip, setExportingZip] = useState(false);

	const exportData = () => {
		downloadWeightCsv("weight-tracker-data.csv", entries, unit);
	};

	const exportZip = async () => {
		setExportingZip(true);
		try {
			await downloadExportZip();
			toast.success(m.export_success());
		} catch {
			toast.error(m.export_failed());
		} finally {
			setExportingZip(false);
		}
	};

	// Clear the typed password whenever the dialog closes so it never lingers
	// in memory or is prefilled the next time the dialog opens.
	const handleDeleteOpenChange = (open: boolean) => {
		setDeleteOpen(open);
		if (!open) {
			setDeletePassword("");
			setPasswordError(null);
		}
	};

	const confirmDelete = async (event: React.MouseEvent<HTMLButtonElement>) => {
		event.preventDefault();
		if (!deletePassword) return;

		setDeleting(true);
		setPasswordError(null);
		try {
			await deleteAccount({ data: { password: deletePassword } });
			queryClient.clear();
			setDeleteOpen(false);
			setDeletePassword("");
			await router.invalidate();
			await router.navigate({ to: "/login" });
		} catch (error) {
			const message = toSafeErrorMessage(error, m.delete_account_error());
			// A rejected password belongs to the field, everything else is a toast.
			if (isAppError(error) && error.code === "INVALID") {
				setPasswordError(message);
				passwordRef.current?.focus();
			} else {
				toast.error(message);
			}
		} finally {
			setDeleting(false);
		}
	};

	return (
		<SettingsSection
			id="data"
			title={m.settings_data_title()}
			description={m.settings_data_description()}
		>
			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.export_data()}</CardTitle>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="space-y-2">
						<p className="text-sm text-muted-foreground">
							{m.export_all_data_description()}
						</p>
						<Button
							type="button"
							onClick={() => void exportZip()}
							disabled={exportingZip}
							aria-busy={exportingZip}
						>
							{exportingZip ? (
								<Loader2 className="size-4 animate-spin" aria-hidden="true" />
							) : (
								<Download className="size-4" aria-hidden="true" />
							)}
							{exportingZip ? m.exporting() : m.export_all_data()}
						</Button>
					</div>
					<div className="space-y-2">
						<p className="text-sm text-muted-foreground">
							{m.export_weights_csv_description()}
						</p>
						<Button
							type="button"
							variant="outline"
							onClick={exportData}
							disabled={weights.isLoading || entries.length === 0}
							aria-describedby={
								entries.length === 0 && !weights.isLoading
									? "export-csv-empty-hint"
									: undefined
							}
						>
							<Download className="size-4" aria-hidden="true" />
							{m.export_weights_csv()}
						</Button>
						{!weights.isLoading && entries.length === 0 ? (
							<p
								id="export-csv-empty-hint"
								className="text-sm text-muted-foreground"
							>
								{m.no_entries_yet()}
							</p>
						) : null}
					</div>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.restore_title()}</CardTitle>
				</CardHeader>
				<CardContent className="space-y-2">
					<p className="text-sm text-muted-foreground">{m.restore_hint()}</p>
					<RestoreButton />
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
					<AlertDialog open={deleteOpen} onOpenChange={handleDeleteOpenChange}>
						<AlertDialogTrigger asChild>
							<Button type="button" variant="destructive">
								{m.delete_account()}
							</Button>
						</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>{m.delete_account()}</AlertDialogTitle>
								<AlertDialogDescription>
									{m.delete_account_dialog_description()}
								</AlertDialogDescription>
							</AlertDialogHeader>
							<div className="space-y-3">
								<div className="space-y-1">
									<p className="text-sm font-medium">
										{m.delete_account_includes_title()}
									</p>
									<ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
										{DELETED_ITEMS.map((item) => (
											<li key={item.key}>{item.label()}</li>
										))}
									</ul>
								</div>
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => void exportZip()}
									disabled={exportingZip}
									aria-busy={exportingZip}
								>
									{exportingZip ? (
										<Loader2
											className="size-4 animate-spin"
											aria-hidden="true"
										/>
									) : (
										<Download className="size-4" aria-hidden="true" />
									)}
									{exportingZip ? m.exporting() : m.export_before_delete()}
								</Button>
							</div>
							<div className="space-y-2">
								<Label htmlFor="delete-account-password">
									{m.delete_account_password()}
								</Label>
								<PasswordInput
									ref={passwordRef}
									id="delete-account-password"
									autoComplete="current-password"
									value={deletePassword}
									onChange={(event) => {
										setDeletePassword(event.target.value);
										setPasswordError(null);
									}}
									aria-invalid={passwordError ? true : undefined}
									aria-describedby={
										passwordError ? "delete-account-password-error" : undefined
									}
								/>
								{passwordError ? (
									<p
										id="delete-account-password-error"
										role="alert"
										className="text-sm text-destructive"
									>
										{passwordError}
									</p>
								) : null}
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
		</SettingsSection>
	);
}

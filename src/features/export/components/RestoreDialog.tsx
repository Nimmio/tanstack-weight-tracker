import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ResponsiveDialog } from "#/components/ResponsiveDialog";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Switch } from "#/components/ui/switch";
import { formatDate } from "#/lib/format";
import { toSafeErrorMessage } from "#/lib/safe-errors";
import { m } from "#/paraglide/messages";
import type { Backup } from "../backup-schema";
import { useRestoreBackup } from "../queries";
import { readBackup } from "../read-backup";
import type { RestoreResult } from "../server/restore.service";

type RestoreDialogProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
};

/**
 * Lists what a backup contains, so the user can tell whether it is the right
 * file.
 *
 * @param props.backup - The parsed backup.
 * @returns The summary.
 */
function BackupSummary({ backup }: { backup: Backup }) {
	const dates = backup.weights.map((entry) => entry.date).sort();
	const first = dates[0];
	const last = dates.at(-1);

	return (
		<div className="rounded-md bg-muted px-3 py-2 text-sm">
			<p className="font-medium">{m.restore_found()}</p>
			<ul>
				<li>
					{m.restore_count_weights({ count: backup.weights.length })}
					{first && last
						? ` (${m.restore_count_range({
								from: formatDate(first, "medium"),
								to: formatDate(last, "medium"),
							})})`
						: null}
				</li>
				<li>{m.restore_count_goals({ count: backup.goals.length })}</li>
				{backup.measurements.length > 0 ? (
					<li>
						{m.restore_count_measurements({
							count: backup.measurements.length,
						})}
					</li>
				) : null}
			</ul>
		</div>
	);
}

/**
 * Restores weights, goals, measurements, and settings from an export ZIP.
 *
 * @param props.open - Whether the dialog is visible.
 * @param props.onOpenChange - Called when the dialog opens or closes.
 * @returns The restore dialog.
 */
export function RestoreDialog({ open, onOpenChange }: RestoreDialogProps) {
	const restore = useRestoreBackup();
	const [backup, setBackup] = useState<Backup | null>(null);
	const [status, setStatus] = useState<"idle" | "reading" | "invalid">("idle");
	const [applySettings, setApplySettings] = useState(true);
	const [result, setResult] = useState<RestoreResult | null>(null);
	// A slow read must not replace the file chosen after it.
	const latestFile = useRef<File | null>(null);

	// The restore goes on when the dialog is closed, so its result still shows.
	const closed = useRef(false);
	useEffect(() => {
		closed.current = false;
		return () => {
			closed.current = true;
		};
	}, []);

	const chooseFile = async (file: File | undefined) => {
		latestFile.current = file ?? null;
		setBackup(null);
		setStatus(file ? "reading" : "idle");
		if (!file) return;
		const parsed = await readBackup(file);
		if (latestFile.current !== file) return;
		setBackup(parsed);
		setStatus(parsed ? "idle" : "invalid");
	};

	const submit = async () => {
		if (!backup) return;
		try {
			const restored = await restore.mutateAsync({ backup, applySettings });
			if (closed.current) toast.success(m.restore_done_title());
			else setResult(restored);
		} catch (error) {
			toast.error(toSafeErrorMessage(error, m.unable_save()));
		}
	};

	return (
		<ResponsiveDialog
			open={open}
			onOpenChange={onOpenChange}
			title={m.restore_title()}
			description={m.restore_description()}
		>
			{result ? (
				<div className="space-y-4">
					<output className="block space-y-1 text-sm">
						<p className="font-medium">{m.restore_done_title()}</p>
						<p className="text-muted-foreground">
							{m.restore_done({
								weights: result.weights,
								goals: result.goals,
								measurements: result.measurements,
							})}
						</p>
						{result.settings ? (
							<p className="text-muted-foreground">
								{m.restore_settings_applied()}
							</p>
						) : null}
						{result.keptCurrentGoal ? (
							<p className="text-muted-foreground">{m.restore_kept_goal()}</p>
						) : null}
					</output>
					<Button type="button" onClick={() => onOpenChange(false)}>
						{m.import_done()}
					</Button>
				</div>
			) : (
				<div className="space-y-4">
					<div className="space-y-2">
						<Label htmlFor="restore-file">{m.restore_file_label()}</Label>
						<Input
							id="restore-file"
							type="file"
							accept=".zip,application/zip"
							disabled={restore.isPending}
							aria-describedby={
								status === "invalid" ? "restore-file-error" : undefined
							}
							aria-invalid={status === "invalid"}
							onChange={(event) => void chooseFile(event.target.files?.[0])}
							className="min-h-10"
						/>
						{status === "reading" ? (
							<output className="block text-sm text-muted-foreground">
								{m.restore_reading()}
							</output>
						) : null}
						{status === "invalid" ? (
							<p
								id="restore-file-error"
								role="alert"
								className="text-sm text-destructive"
							>
								{m.restore_invalid()}
							</p>
						) : null}
					</div>

					{backup ? <BackupSummary backup={backup} /> : null}

					{backup?.settings ? (
						<div className="flex items-start justify-between gap-4">
							<div>
								<Label htmlFor="restore-settings">{m.restore_settings()}</Label>
								<p
									id="restore-settings-hint"
									className="mt-1 text-sm text-muted-foreground"
								>
									{m.restore_settings_hint()}
								</p>
							</div>
							<Switch
								id="restore-settings"
								checked={applySettings}
								onCheckedChange={setApplySettings}
								disabled={restore.isPending}
								aria-describedby="restore-settings-hint"
							/>
						</div>
					) : null}

					<div className="flex flex-wrap justify-end gap-2">
						<Button
							type="button"
							variant="outline"
							disabled={restore.isPending}
							onClick={() => onOpenChange(false)}
						>
							{m.cancel()}
						</Button>
						<Button
							type="button"
							onClick={() => void submit()}
							disabled={!backup || restore.isPending}
						>
							{restore.isPending ? m.saving() : m.restore_confirm()}
						</Button>
					</div>
				</div>
			)}
		</ResponsiveDialog>
	);
}

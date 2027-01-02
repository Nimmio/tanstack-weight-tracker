import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ResponsiveDialog } from "#/components/ResponsiveDialog";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Progress } from "#/components/ui/progress";
import { Switch } from "#/components/ui/switch";
import { isAppError } from "#/lib/errors";
import { formatDate } from "#/lib/format";
import { toSafeErrorMessage } from "#/lib/safe-errors";
import { m } from "#/paraglide/messages";
import type { Backup } from "../backup-schema";
import { useRestoreBackup } from "../queries";
import { readBackup } from "../read-backup";
import type { PhotoRestoreResult } from "../restore-photos";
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
				{backup.photos?.length ? (
					<li>{m.restore_count_photos({ count: backup.photos.length })}</li>
				) : null}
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
 * Reports the restored photos and how to get those that are still missing.
 *
 * @param props.photos - Outcome of the photo upload.
 * @param props.missing - Photos the account lacked before the upload.
 * @returns The message, or nothing when there were no photos to add.
 */
function PhotoResult({
	photos,
	missing,
}: {
	photos: PhotoRestoreResult;
	missing: number;
}) {
	const { added, failed, error } = photos;
	// Limits explain themselves; any other cause is just an interruption.
	const reason =
		isAppError(error) && error.code === "NOT_FOUND"
			? m.restore_photos_interrupted()
			: toSafeErrorMessage(error, m.restore_photos_interrupted());
	return (
		<>
			{added > 0 ? (
				<p className="text-muted-foreground">
					{m.restore_photos_done({ count: added })}
				</p>
			) : null}
			{failed > 0 ? (
				<p className="text-destructive">
					{m.restore_photos_failed({ count: failed })}
				</p>
			) : null}
			{error ? (
				<p className="text-destructive">
					{reason} {m.restore_photos_retry({ count: missing - added - failed })}
				</p>
			) : null}
		</>
	);
}

/**
 * Restores weights, goals, measurements, photos, and settings from an export
 * ZIP.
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
	const [result, setResult] = useState<
		(RestoreResult & { photos: PhotoRestoreResult }) | null
	>(null);
	const [photoProgress, setPhotoProgress] = useState<{
		done: number;
		total: number;
	} | null>(null);
	// A slow read must not replace the file chosen after it.
	const latestFile = useRef<File | null>(null);

	// The restore goes on when the user leaves the page, so its result still shows.
	const closed = useRef(false);
	useEffect(() => {
		closed.current = false;
		return () => {
			closed.current = true;
		};
	}, []);

	const handleOpenChange = (next: boolean) => {
		// A second restore must not start while this one is still uploading.
		if (!next && restore.isPending) return;
		onOpenChange(next);
	};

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
		const file = latestFile.current;
		if (!backup || !file) return;
		try {
			const restored = await restore.mutateAsync({
				file,
				backup,
				applySettings,
				onPhotoProgress: (done, total) => setPhotoProgress({ done, total }),
			});
			const { failed, error } = restored.photos;
			if (closed.current && (failed > 0 || error)) {
				toast.warning(m.restore_photos_incomplete_toast());
			} else if (closed.current) toast.success(m.restore_done_title());
			else setResult(restored);
		} catch (error) {
			toast.error(toSafeErrorMessage(error, m.unable_save()));
		} finally {
			setPhotoProgress(null);
		}
	};

	return (
		<ResponsiveDialog
			open={open}
			onOpenChange={handleOpenChange}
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
						<PhotoResult
							photos={result.photos}
							missing={result.missingPhotos.length}
						/>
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

					{photoProgress ? (
						<div className="space-y-2">
							<output className="block text-sm">
								{m.restore_photos_progress({
									current: photoProgress.done + 1,
									total: photoProgress.total,
								})}
							</output>
							<Progress
								value={(photoProgress.done / photoProgress.total) * 100}
								aria-label={m.restore_photos_label()}
							/>
							<p className="text-sm text-muted-foreground">
								{m.restore_photos_keep_open()}
							</p>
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

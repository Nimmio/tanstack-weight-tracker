import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ResponsiveDialog } from "#/components/ResponsiveDialog";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { UnitToggle } from "#/features/settings/components/UnitToggle";
import { useWeightUnit } from "#/features/settings/queries";
import type { WeightUnit } from "#/features/settings/schemas";
import { formatDate } from "#/lib/format";
import { toSafeErrorMessage } from "#/lib/safe-errors";
import { formatWeight } from "#/lib/units";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { detectImportUnit, parseWeightImportCsv } from "../import";
import { findUnusualRows } from "../plausibility";
import { useImportWeights, useWeights } from "../queries";
import { type ImportMode, MAX_IMPORT_TEXT_LENGTH } from "../schemas";

const PREVIEW_LIMIT = 5;
const ERROR_LIMIT = 50;

type ImportWeightsDialogProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
};

type ImportSummary = {
	created: number;
	skipped: number;
	updated: number;
};

/**
 * Reads a file's text, falling back to FileReader where Blob.text is missing.
 *
 * @param file - The selected CSV file.
 * @returns The file contents.
 */
async function readFileText(file: File): Promise<string> {
	if (typeof file.text === "function") {
		return file.text();
	}
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () =>
			resolve(typeof reader.result === "string" ? reader.result : "");
		reader.onerror = () =>
			reject(reader.error ?? new Error("Could not read file"));
		reader.readAsText(file);
	});
}

/**
 * CSV import flow: choose a file, unit, and how to treat existing days, review
 * a preview and per-line errors, confirm the write, then show the
 * created/updated/skipped summary.
 *
 * @param props.open - Whether the dialog is visible.
 * @param props.onOpenChange - Called when the dialog opens or closes.
 * @returns The responsive import dialog.
 */
export function ImportWeightsDialog({
	open,
	onOpenChange,
}: ImportWeightsDialogProps) {
	const defaultUnit = useWeightUnit();
	const importWeights = useImportWeights();
	const [chosenUnit, setChosenUnit] = useState<WeightUnit | null>(null);
	const [mode, setMode] = useState<ImportMode>("skip");
	const [fileName, setFileName] = useState<string | null>(null);
	const [rawText, setRawText] = useState<string | null>(null);
	const [fileError, setFileError] = useState<string | null>(null);
	const [summary, setSummary] = useState<ImportSummary | null>(null);

	const headerUnit = useMemo(
		() => (rawText === null ? null : detectImportUnit(rawText)),
		[rawText],
	);
	// An explicit choice wins over the file header, which wins over the profile.
	const unit = chosenUnit ?? headerUnit ?? defaultUnit;
	const unitFromHeader = chosenUnit === null && headerUnit !== null;
	const parsed = useMemo(
		() => (rawText === null ? null : parseWeightImportCsv(rawText, unit)),
		[rawText, unit],
	);

	const storedEntries = useWeights().data;
	const unusualRows = useMemo(
		() => findUnusualRows(parsed?.valid ?? [], storedEntries ?? []),
		[parsed, storedEntries],
	);

	const reset = () => {
		setChosenUnit(null);
		setMode("skip");
		setFileName(null);
		setRawText(null);
		setFileError(null);
		setSummary(null);
	};

	const handleOpenChange = (next: boolean) => {
		if (!next) reset();
		onOpenChange(next);
	};

	const handleFileChange = async (
		event: React.ChangeEvent<HTMLInputElement>,
	) => {
		const file = event.target.files?.[0];
		setSummary(null);
		setFileError(null);
		setRawText(null);
		setFileName(null);
		if (!file) return;

		if (file.size > MAX_IMPORT_TEXT_LENGTH) {
			setFileError(m.import_too_large());
			return;
		}
		try {
			const text = await readFileText(file);
			setFileName(file.name);
			setRawText(text);
		} catch {
			setFileError(m.import_read_error());
		}
	};

	const submit = async () => {
		if (!parsed || parsed.valid.length === 0) return;
		try {
			const result = await importWeights.mutateAsync({
				entries: parsed.valid,
				mode,
			});
			setSummary(result);
			setRawText(null);
			setFileName(null);
		} catch (error) {
			toast.error(toSafeErrorMessage(error, m.unable_save()));
		}
	};

	const previewRows = parsed?.valid.slice(0, PREVIEW_LIMIT) ?? [];
	const previewMore = Math.max(0, (parsed?.valid.length ?? 0) - PREVIEW_LIMIT);
	const errors = parsed?.errors ?? [];
	const visibleErrors = errors.slice(0, ERROR_LIMIT);
	const moreErrors = Math.max(0, errors.length - ERROR_LIMIT);

	return (
		<ResponsiveDialog
			open={open}
			onOpenChange={handleOpenChange}
			title={m.import_title()}
			description={m.import_description()}
			contentClassName="max-w-xl"
		>
			{summary ? (
				<div className="space-y-4">
					<div>
						<p className="font-medium">{m.import_result_title()}</p>
						<p className="text-sm text-muted-foreground">
							{m.import_result_summary({
								created: summary.created,
								updated: summary.updated,
								skipped: summary.skipped,
							})}
						</p>
					</div>
					<Button type="button" onClick={() => handleOpenChange(false)}>
						{m.import_done()}
					</Button>
				</div>
			) : (
				<div className="space-y-4">
					<div className="space-y-2">
						<p className="text-sm font-medium">{m.import_unit_label()}</p>
						<UnitToggle
							value={unit}
							onChange={setChosenUnit}
							ariaLabel={m.import_unit_label()}
						/>
						{unitFromHeader ? (
							<p className="text-xs text-muted-foreground">
								{m.import_unit_from_header()}
							</p>
						) : null}
					</div>

					<div className="space-y-2">
						<p className="text-sm font-medium">{m.import_existing_label()}</p>
						<ToggleGroup
							type="single"
							value={mode}
							onValueChange={(next) => {
								if (next === "skip" || next === "update") {
									setMode(next);
								}
							}}
							disabled={importWeights.isPending}
							aria-label={m.import_existing_label()}
							size="sm"
						>
							<ToggleGroupItem
								value="skip"
								className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
							>
								{m.import_existing_skip()}
							</ToggleGroupItem>
							<ToggleGroupItem
								value="update"
								className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
							>
								{m.import_existing_replace()}
							</ToggleGroupItem>
						</ToggleGroup>
						<p
							aria-live="polite"
							className={
								mode === "update"
									? "text-sm text-destructive"
									: "text-xs text-muted-foreground"
							}
						>
							{mode === "update"
								? m.import_existing_replace_hint()
								: m.import_existing_skip_hint()}
						</p>
					</div>

					<div className="space-y-2">
						<Label htmlFor="import-file">{m.import_file_label()}</Label>
						<Input
							id="import-file"
							type="file"
							accept=".csv,text/csv"
							onChange={(event) => {
								void handleFileChange(event);
							}}
							className="min-h-10"
						/>
						{fileName ? (
							<p className="text-xs text-muted-foreground">{fileName}</p>
						) : null}
						{fileError ? (
							<p role="alert" className="text-sm text-destructive">
								{fileError}
							</p>
						) : null}
					</div>

					{unusualRows.length > 0 ? (
						<output className="block rounded-md bg-muted px-3 py-2 text-sm">
							{m.import_unusual({
								count: unusualRows.length,
								date: formatDate(unusualRows[0].date, "medium"),
							})}
						</output>
					) : null}

					{parsed && previewRows.length > 0 ? (
						<div className="space-y-2">
							<p className="text-sm font-medium">{m.import_preview_title()}</p>
							<div className="overflow-x-auto rounded-md border">
								<table className="w-full text-left text-sm">
									<thead className="border-b bg-muted/50 text-xs text-muted-foreground">
										<tr>
											<th className="px-3 py-2 font-medium">{m.date()}</th>
											<th className="px-3 py-2 font-medium">{m.weight()}</th>
											<th className="px-3 py-2 font-medium">{m.note()}</th>
										</tr>
									</thead>
									<tbody>
										{previewRows.map((entry) => (
											<tr key={entry.date} className="border-b last:border-0">
												<td className="px-3 py-2">
													{formatDate(entry.date, "medium")}
												</td>
												<td className="px-3 py-2">
													{formatWeight(entry.weightKg, unit)}
												</td>
												<td className="px-3 py-2">{entry.note ?? ""}</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
							{previewMore > 0 ? (
								<p className="text-xs text-muted-foreground">
									{m.import_preview_more({ count: previewMore })}
								</p>
							) : null}
						</div>
					) : null}

					{visibleErrors.length > 0 ? (
						<div className="space-y-2">
							<p className="text-sm font-medium text-destructive">
								{m.import_errors_title()}
							</p>
							<ul className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-destructive/30 px-3 py-2 text-sm text-destructive">
								{visibleErrors.map((error) => (
									<li key={error.line}>
										{m.import_error_line({
											line: String(error.line),
											reason: localizeValidationMessage(error.reason, unit),
										})}
									</li>
								))}
								{moreErrors > 0 ? (
									<li>{m.import_more_errors({ count: moreErrors })}</li>
								) : null}
							</ul>
						</div>
					) : null}

					<div className="flex flex-wrap justify-end gap-2">
						<Button
							type="button"
							variant="outline"
							onClick={() => handleOpenChange(false)}
						>
							{m.cancel()}
						</Button>
						<Button
							type="button"
							onClick={() => {
								void submit();
							}}
							disabled={
								!parsed || parsed.valid.length === 0 || importWeights.isPending
							}
						>
							{importWeights.isPending
								? m.saving()
								: m.import_confirm({
										count: parsed?.valid.length ?? 0,
									})}
						</Button>
					</div>
				</div>
			)}
		</ResponsiveDialog>
	);
}

import { Loader2, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DatePickerField } from "#/components/DatePickerField";
import { PhotoPicker } from "#/components/PhotoPicker";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Textarea } from "#/components/ui/textarea";
import type { WeightUnit } from "#/features/settings/schemas";
import { useMediaQuery } from "#/hooks/use-media-query";
import { todayIso } from "#/lib/dates";
import { formatWeight, fromDisplay, toDisplay, unitSymbol } from "#/lib/units";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { createWeightSchema } from "../schemas";

export type WeightFormValues = {
	date: string;
	weightKg: number;
	note?: string;
	photoFile?: File;
};

type WeightFormProps = {
	unit: WeightUnit;
	initialValues?: {
		date?: string;
		weightKg?: number;
		note?: string | null;
	};
	defaultWeightKg?: number;
	existingEntries?: Array<{ date: string; weightKg: number }>;
	submitLabel?: string;
	isSubmitting?: boolean;
	onSubmit: (values: WeightFormValues) => void | Promise<void>;
	onCancel?: () => void;
	enablePhoto?: boolean;
};

/**
 * Add/edit form for a weight entry. Input is shown in the user's unit and
 * converted to kilograms exactly once, before validation and submit.
 *
 * @param props.unit - The user's display unit.
 * @param props.initialValues - Existing entry values for edit mode.
 * @param props.defaultWeightKg - Prefill for a new entry.
 * @param props.existingEntries - Entries used to warn about a replaced date.
 * @param props.submitLabel - Label for the submit button.
 * @param props.isSubmitting - Disables controls while a mutation runs.
 * @param props.onSubmit - Receives validated kilograms and a plain date.
 * @param props.onCancel - Optional cancel handler.
 * @param props.enablePhoto - Shows the progress-photo picker.
 * @returns The weight form.
 */
export function WeightForm({
	unit,
	initialValues,
	defaultWeightKg,
	existingEntries = [],
	submitLabel,
	isSubmitting = false,
	onSubmit,
	onCancel,
	enablePhoto = false,
}: WeightFormProps) {
	const [date, setDate] = useState(initialValues?.date ?? todayIso());
	const [weight, setWeight] = useState(() => {
		const initialKg = initialValues?.weightKg ?? defaultWeightKg;
		return initialKg === undefined ? "" : String(toDisplay(initialKg, unit));
	});
	const [note, setNote] = useState(initialValues?.note ?? "");
	const [showNote, setShowNote] = useState(Boolean(initialValues?.note));
	const [weightError, setWeightError] = useState<string | null>(null);
	const [dateError, setDateError] = useState<string | null>(null);
	const [generalError, setGeneralError] = useState<string | null>(null);
	const [photoFiles, setPhotoFiles] = useState<File[]>([]);
	const weightInputRef = useRef<HTMLInputElement>(null);
	const dateFieldRef = useRef<HTMLDivElement>(null);
	const focusApplied = useRef(false);
	// Touch and coarse pointers would open the keyboard immediately, so only
	// autofocus on precise pointers. useMediaQuery starts false during SSR.
	const finePointer = useMediaQuery("(pointer: fine)");

	useEffect(() => {
		if (!finePointer || focusApplied.current) {
			return;
		}
		focusApplied.current = true;
		weightInputRef.current?.focus();
	}, [finePointer]);

	const focusInvalidField = (field: "weight" | "date") => {
		if (field === "weight") {
			weightInputRef.current?.focus();
			return;
		}
		dateFieldRef.current?.querySelector<HTMLElement>("#weight-date")?.focus();
	};

	const existing = existingEntries.find((entry) => entry.date === date);
	const stepSize = 0.1;
	const stepLabel = `${stepSize} ${unitSymbol(unit)}`;
	const step = (direction: 1 | -1) => {
		const current = Number(weight.replace(",", "."));
		const next =
			(Number.isFinite(current) ? current : 0) + direction * stepSize;
		setWeight(String(Math.max(0, Math.round(next * 10) / 10)));
	};

	const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setWeightError(null);
		setDateError(null);
		setGeneralError(null);

		const numericWeight = Number(weight.replace(",", "."));
		if (!weight.trim() || !Number.isFinite(numericWeight)) {
			setWeightError(m.weight_required({ unit: unitSymbol(unit) }));
			focusInvalidField("weight");
			return;
		}

		let weightKg: number;
		try {
			weightKg = fromDisplay(numericWeight, unit);
		} catch (conversionError) {
			setWeightError(
				conversionError instanceof Error
					? conversionError.message
					: m.valid_weight(),
			);
			focusInvalidField("weight");
			return;
		}

		const parsed = createWeightSchema.safeParse({
			date,
			weightKg,
			note: note.trim() || undefined,
		});

		if (!parsed.success) {
			const issue = parsed.error.issues[0];
			const message = localizeValidationMessage(
				issue?.message ?? m.check_values(),
				unit,
			);
			if (issue?.path[0] === "date") {
				setDateError(message);
				focusInvalidField("date");
			} else if (issue?.path[0] === "weightKg") {
				setWeightError(message);
				focusInvalidField("weight");
			} else {
				setGeneralError(message);
			}
			return;
		}

		try {
			await onSubmit({ ...parsed.data, photoFile: photoFiles[0] });
		} catch (submitError) {
			setGeneralError(
				submitError instanceof Error
					? localizeValidationMessage(submitError.message, unit)
					: m.unable_save(),
			);
		}
	};

	return (
		<form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
			<div className="max-h-[65dvh] space-y-4 overflow-y-auto px-1">
				<div className="space-y-2">
					<Label htmlFor="weight-value">
						{m.weight()} ({unitSymbol(unit)})
					</Label>
					<div className="flex items-center gap-2">
						<Button
							type="button"
							variant="outline"
							size="icon"
							onClick={() => step(-1)}
							aria-label={m.decrease_weight({ step: stepLabel })}
						>
							<Minus className="size-4" aria-hidden="true" />
						</Button>
						<div className="relative flex-1">
							<Input
								ref={weightInputRef}
								id="weight-value"
								type="number"
								inputMode="decimal"
								step="0.1"
								min="0"
								value={weight}
								onFocus={(event) => event.currentTarget.select()}
								onWheel={(event) => event.currentTarget.blur()}
								onChange={(event) => setWeight(event.target.value)}
								aria-invalid={Boolean(weightError)}
								aria-describedby={weightError ? "weight-error" : undefined}
								className="h-14 pr-12 text-center text-2xl"
							/>
							<span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
								{unitSymbol(unit)}
							</span>
						</div>
						<Button
							type="button"
							variant="outline"
							size="icon"
							onClick={() => step(1)}
							aria-label={m.increase_weight({ step: stepLabel })}
						>
							<Plus className="size-4" aria-hidden="true" />
						</Button>
					</div>
					{weightError ? (
						<p
							id="weight-error"
							role="alert"
							className="text-sm text-destructive"
						>
							{weightError}
						</p>
					) : null}
				</div>

				<div ref={dateFieldRef} className="space-y-1">
					<DatePickerField
						id="weight-date"
						label={m.date()}
						value={date}
						onChange={setDate}
						invalid={Boolean(dateError)}
						describedBy={
							dateError
								? "weight-date-hint weight-date-error"
								: "weight-date-hint"
						}
					/>
					<p id="weight-date-hint" className="text-xs text-muted-foreground">
						{m.one_entry_per_day_hint()}
					</p>
				</div>
				{dateError ? (
					<p
						id="weight-date-error"
						role="alert"
						className="text-sm text-destructive"
					>
						{dateError}
					</p>
				) : null}
				{existing ? (
					<p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
						{m.already_logged({
							weight: formatWeight(existing.weightKg, unit),
						})}
					</p>
				) : null}

				{enablePhoto ? (
					<div className="space-y-2">
						<Label htmlFor="weight-photo">{m.progress_photo_optional()}</Label>
						<PhotoPicker
							id="weight-photo"
							files={photoFiles}
							onChange={setPhotoFiles}
							disabled={isSubmitting}
						/>
					</div>
				) : null}

				{showNote ? (
					<div className="space-y-2">
						<div className="flex items-center justify-between">
							<Label htmlFor="weight-note">{m.note_optional()}</Label>
							<Button
								type="button"
								variant="ghost"
								size="xs"
								onClick={() => setShowNote(false)}
							>
								{m.hide_note()}
							</Button>
						</div>
						<Textarea
							id="weight-note"
							value={note}
							maxLength={500}
							rows={3}
							onChange={(event) => setNote(event.target.value)}
						/>
					</div>
				) : (
					<Button
						type="button"
						variant="ghost"
						size="sm"
						className="self-start"
						onClick={() => setShowNote(true)}
					>
						{m.add_note()}
					</Button>
				)}

				{generalError ? (
					<p role="alert" className="text-sm text-destructive">
						{generalError}
					</p>
				) : null}
			</div>

			<div className="sticky bottom-0 -mx-1 flex justify-end gap-2 border-t bg-background/95 px-1 pt-3 pb-1 backdrop-blur">
				{onCancel ? (
					<Button type="button" variant="ghost" onClick={onCancel}>
						{m.cancel()}
					</Button>
				) : null}
				<Button type="submit" disabled={isSubmitting}>
					{isSubmitting ? (
						<>
							<Loader2 className="size-4 animate-spin" aria-hidden="true" />
							{m.saving()}
						</>
					) : (
						(submitLabel ?? m.save_weight())
					)}
				</Button>
			</div>
		</form>
	);
}

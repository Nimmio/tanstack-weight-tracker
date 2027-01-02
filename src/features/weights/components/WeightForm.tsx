import {
	Camera,
	Loader2,
	Minus,
	Pencil,
	Plus,
	TriangleAlert,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DatePickerField } from "#/components/DatePickerField";
import { PhotoPicker } from "#/components/PhotoPicker";
import { SignInLink } from "#/components/SignInLink";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Textarea } from "#/components/ui/textarea";
import type { WeightPoint } from "#/features/progress/calc";
import type { WeightUnit } from "#/features/settings/schemas";
import { useMediaQuery } from "#/hooks/use-media-query";
import { todayIso } from "#/lib/dates";
import { formatDecimalInput, parseDecimalInput } from "#/lib/decimal-input";
import { formatDate } from "#/lib/format";
import { toSafeErrorMessage } from "#/lib/safe-errors";
import { formatWeight, fromDisplay, toDisplay, unitSymbol } from "#/lib/units";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { findUnusualWeight } from "../plausibility";
import { createWeightSchema } from "../schemas";
import { tapeBounds } from "../tape";
import { WeightTape } from "./WeightTape";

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
	comparisonEntries?: WeightPoint[];
	submitLabel?: string;
	isSubmitting?: boolean;
	isPaused?: boolean;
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
 * @param props.comparisonEntries - Entries used to question an unusual weight
 *   before it is saved. Leave out the entry being edited.
 * @param props.submitLabel - Label for the submit button.
 * @param props.isSubmitting - Disables controls while a mutation runs.
 * @param props.isPaused - The running mutation waits for a connection.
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
	comparisonEntries = [],
	submitLabel,
	isSubmitting = false,
	isPaused = false,
	onSubmit,
	onCancel,
	enablePhoto = false,
}: WeightFormProps) {
	const [date, setDate] = useState(initialValues?.date ?? todayIso());
	const [weight, setWeight] = useState(() => {
		const initialKg = initialValues?.weightKg ?? defaultWeightKg;
		return initialKg === undefined
			? ""
			: formatDecimalInput(toDisplay(initialKg, unit));
	});
	// Last valid weight, where the tape rests. It stays null without an earlier
	// weight: an invented start value would invite wrong entries.
	const [tapeValue, setTapeValue] = useState(() => parseDecimalInput(weight));
	const [note, setNote] = useState(initialValues?.note ?? "");
	const [showNote, setShowNote] = useState(Boolean(initialValues?.note));
	const [showPhoto, setShowPhoto] = useState(false);
	const [openedField, setOpenedField] = useState<
		"weight-photo" | "weight-note" | null
	>(null);
	const [unusualWarning, setUnusualWarning] = useState<string | null>(null);
	const [weightError, setWeightError] = useState<string | null>(null);
	const [dateError, setDateError] = useState<string | null>(null);
	const [generalError, setGeneralError] = useState<string | null>(null);
	// Kept besides its message, to offer a new login after an expired session.
	const [saveError, setSaveError] = useState<unknown>(null);
	const [photoFiles, setPhotoFiles] = useState<File[]>([]);
	const initialWeight = useRef(weight);
	const extrasRef = useRef<HTMLDivElement>(null);
	const warningRef = useRef<HTMLParagraphElement>(null);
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

	// The opened area replaces its button, so move focus there with it.
	useEffect(() => {
		if (openedField) {
			extrasRef.current?.querySelector<HTMLElement>(`#${openedField}`)?.focus();
		}
	}, [openedField]);

	useEffect(() => {
		if (unusualWarning) {
			warningRef.current?.scrollIntoView?.({ block: "nearest" });
		}
	}, [unusualWarning]);

	const changeWeight = (next: string) => {
		setWeight(next);
		const value = parseDecimalInput(next);
		const { min, max } = tapeBounds(unit);
		if (tapeValue !== null && value !== null && value >= min && value <= max) {
			setTapeValue(value);
		}
		setUnusualWarning(null);
	};
	const changeDate = (next: string) => {
		setDate(next);
		setUnusualWarning(null);
	};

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
	const step = (delta: number) => {
		const next = (parseDecimalInput(weight) ?? 0) + delta;
		changeWeight(formatDecimalInput(Math.max(0, Math.round(next * 10) / 10)));
	};
	const handleWeightKeyDown = (
		event: React.KeyboardEvent<HTMLInputElement>,
	) => {
		const delta = {
			ArrowUp: stepSize,
			ArrowDown: -stepSize,
			PageUp: 1,
			PageDown: -1,
		}[event.key];
		if (delta === undefined || isSubmitting) return;
		event.preventDefault();
		step(delta);
	};

	const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setWeightError(null);
		setDateError(null);
		setGeneralError(null);
		setSaveError(null);

		const numericWeight = parseDecimalInput(weight);
		if (numericWeight === null) {
			setWeightError(m.weight_required({ unit: unitSymbol(unit) }));
			focusInvalidField("weight");
			return;
		}

		let weightKg: number;
		try {
			weightKg = fromDisplay(numericWeight, unit);
		} catch {
			setWeightError(m.valid_weight());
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

		// Editing only the note of an old outlier must not question its weight.
		const changed =
			!initialValues ||
			date !== initialValues.date ||
			weight !== initialWeight.current;
		const unusual =
			changed && !unusualWarning
				? findUnusualWeight(parsed.data, comparisonEntries)
				: null;
		if (unusual) {
			setUnusualWarning(
				m.weight_unusual({
					diff: formatWeight(unusual.diffKg, unit),
					date: formatDate(unusual.date, "medium"),
					weight: formatWeight(unusual.weightKg, unit),
				}),
			);
			return;
		}

		try {
			await onSubmit({ ...parsed.data, photoFile: photoFiles[0] });
		} catch (submitError) {
			setSaveError(submitError);
			setGeneralError(toSafeErrorMessage(submitError, m.unable_save(), unit));
		}
	};

	let saveLabel = submitLabel ?? m.save_weight();
	if (unusualWarning) {
		saveLabel = m.save_anyway();
	} else if (existing) {
		saveLabel = m.replace_entry();
	}

	return (
		<form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
			<div className="max-h-[min(65dvh,calc(80dvh-12rem))] space-y-4 overflow-y-auto px-1">
				<div className="space-y-2">
					<Label htmlFor="weight-value">
						{m.weight()} ({unitSymbol(unit)})
					</Label>
					<div className="flex items-center gap-2">
						<Button
							type="button"
							variant="outline"
							size="icon"
							onClick={() => step(-stepSize)}
							aria-label={m.decrease_weight({ step: stepLabel })}
						>
							<Minus className="size-4" aria-hidden="true" />
						</Button>
						<div className="relative flex-1">
							<Input
								ref={weightInputRef}
								id="weight-value"
								type="text"
								inputMode="decimal"
								value={weight}
								onFocus={(event) => event.currentTarget.select()}
								onKeyDown={handleWeightKeyDown}
								onChange={(event) => changeWeight(event.target.value)}
								aria-invalid={Boolean(weightError)}
								aria-describedby={
									weightError
										? "weight-error"
										: unusualWarning
											? "weight-unusual"
											: undefined
								}
								className="h-16 rounded-none border-0 border-b border-muted-foreground bg-transparent px-10 text-center text-5xl font-semibold tabular-nums shadow-none max-[359px]:text-4xl focus-visible:rounded-md md:text-5xl dark:bg-transparent"
							/>
							<span className="pointer-events-none absolute inset-y-0 right-3 flex items-end pb-3 text-sm text-muted-foreground">
								{unitSymbol(unit)}
							</span>
						</div>
						<Button
							type="button"
							variant="outline"
							size="icon"
							onClick={() => step(stepSize)}
							aria-label={m.increase_weight({ step: stepLabel })}
						>
							<Plus className="size-4" aria-hidden="true" />
						</Button>
					</div>
					{tapeValue !== null ? (
						<div className="space-y-1.5 pt-1">
							<WeightTape
								value={tapeValue}
								unit={unit}
								disabled={isSubmitting}
								onChange={(value) => changeWeight(formatDecimalInput(value))}
							/>
							<p className="text-center text-xs text-muted-foreground">
								{m.tape_hint()}
							</p>
						</div>
					) : null}
					{weightError ? (
						<p
							id="weight-error"
							role="alert"
							className="text-sm text-destructive"
						>
							{weightError}
						</p>
					) : null}
					{unusualWarning ? (
						<p
							ref={warningRef}
							id="weight-unusual"
							role="alert"
							className="flex gap-2 rounded-md bg-muted px-3 py-2 text-sm"
						>
							<TriangleAlert
								className="mt-0.5 size-4 shrink-0"
								aria-hidden="true"
							/>
							<span>{unusualWarning}</span>
						</p>
					) : null}
				</div>

				<div ref={dateFieldRef} className="space-y-1">
					<DatePickerField
						id="weight-date"
						label={m.date()}
						value={date}
						onChange={changeDate}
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

				<div ref={extrasRef} className="space-y-4">
					{(enablePhoto && !showPhoto) || !showNote ? (
						<div className="flex gap-2">
							{enablePhoto && !showPhoto ? (
								<Button
									type="button"
									variant="outline"
									className="h-11 flex-1"
									aria-expanded={false}
									onClick={() => {
										setShowPhoto(true);
										setOpenedField("weight-photo");
									}}
								>
									<Camera className="size-4" aria-hidden="true" />
									{m.photo()}
								</Button>
							) : null}
							{showNote ? null : (
								<Button
									type="button"
									variant="outline"
									className="h-11 flex-1"
									aria-expanded={false}
									onClick={() => {
										setShowNote(true);
										setOpenedField("weight-note");
									}}
								>
									<Pencil className="size-4" aria-hidden="true" />
									{m.note()}
								</Button>
							)}
						</div>
					) : null}

					{enablePhoto && showPhoto ? (
						<div className="relative space-y-2 [&_label:has(:focus-visible)]:ring-[3px] [&_label:has(:focus-visible)]:ring-ring/50">
							<Label htmlFor="weight-photo">
								{m.progress_photo_optional()}
							</Label>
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
							<Label htmlFor="weight-note">{m.note_optional()}</Label>
							<Textarea
								id="weight-note"
								value={note}
								maxLength={500}
								rows={3}
								onChange={(event) => setNote(event.target.value)}
							/>
						</div>
					) : null}
				</div>

				{generalError ? (
					<div>
						<p role="alert" className="text-sm text-destructive">
							{generalError}
						</p>
						<SignInLink error={saveError} />
					</div>
				) : null}
			</div>

			{isPaused ? (
				<output className="block rounded-md bg-muted px-3 py-2 text-sm">
					{m.offline_pending()}
				</output>
			) : null}

			<div className="-mx-1 flex justify-end gap-2 border-t px-1 pt-3 pb-1">
				{onCancel ? (
					<Button type="button" variant="ghost" onClick={onCancel}>
						{isPaused ? m.close() : m.cancel()}
					</Button>
				) : null}
				<Button type="submit" disabled={isSubmitting}>
					{isSubmitting ? (
						<>
							<Loader2 className="size-4 animate-spin" aria-hidden="true" />
							{m.saving()}
						</>
					) : (
						saveLabel
					)}
				</Button>
			</div>
		</form>
	);
}

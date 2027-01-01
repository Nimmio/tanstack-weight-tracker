import { useEffect, useRef, useState } from "react";
import { DatePickerField } from "#/components/DatePickerField";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import type { WeightUnit } from "#/features/settings/schemas";
import { MIN_WEIGHT_KG } from "#/features/weights/schemas";
import { useMediaQuery } from "#/hooks/use-media-query";
import { daysBetweenIso, todayIso } from "#/lib/dates";
import { formatDecimalInput, parseDecimalInput } from "#/lib/decimal-input";
import { formatNumber } from "#/lib/format";
import { fromDisplay, toDisplay, unitSymbol } from "#/lib/units";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { suggestGoalType } from "../direction";
import {
	type GoalType,
	type UpsertGoalInput,
	upsertGoalSchema,
} from "../schemas";

const GOAL_TYPES: Array<{ value: GoalType; label: () => string }> = [
	{ value: "CUT", label: m.goal_type_cut },
	{ value: "BULK", label: m.goal_type_bulk },
	{ value: "MAINTAIN", label: m.goal_type_maintain },
];

type GoalFormProps = {
	unit: WeightUnit;
	initialValues?: {
		targetWeightKg?: number;
		startWeightKg?: number | null;
		targetDate?: string | null;
		type?: GoalType;
		bandKg?: number | null;
	};
	defaultStartWeightKg?: number;
	currentWeightKg?: number;
	isSubmitting?: boolean;
	submitLabel?: string;
	onSubmit: (values: UpsertGoalInput) => void | Promise<void>;
	onCancel?: () => void;
};

/**
 * Form for the user's target weight, optional start weight, and target date.
 * Values are entered in the user's unit and converted to kilograms on submit.
 *
 * @param props.unit - The user's display unit.
 * @param props.initialValues - Existing goal values in kilograms.
 * @param props.defaultStartWeightKg - Oldest recorded weight used as a default.
 * @param props.currentWeightKg - Latest weight used for the rate hint.
 * @param props.isSubmitting - Disables controls during a mutation.
 * @param props.submitLabel - Overrides the submit button label.
 * @param props.onSubmit - Receives validated kilograms.
 * @param props.onCancel - Optional cancel handler.
 * @returns The goal form.
 */
export function GoalForm({
	unit,
	initialValues,
	defaultStartWeightKg,
	currentWeightKg,
	isSubmitting = false,
	submitLabel = m.save_goal(),
	onSubmit,
	onCancel,
}: GoalFormProps) {
	const [targetWeight, setTargetWeight] = useState(
		initialValues?.targetWeightKg !== undefined
			? formatDecimalInput(toDisplay(initialValues.targetWeightKg, unit))
			: "",
	);
	const [startWeight, setStartWeight] = useState(() => {
		const start = initialValues?.startWeightKg ?? defaultStartWeightKg;
		return start === undefined || start === null
			? ""
			: formatDecimalInput(toDisplay(start, unit));
	});
	const [targetDate, setTargetDate] = useState(initialValues?.targetDate ?? "");
	const [type, setType] = useState<GoalType>(initialValues?.type ?? "CUT");
	const [band, setBand] = useState(
		initialValues?.type === "MAINTAIN" && initialValues.bandKg !== undefined
			? formatDecimalInput(toDisplay(initialValues.bandKg ?? 1, unit))
			: "",
	);
	const [error, setError] = useState<string | null>(null);
	const [errorField, setErrorField] = useState<
		"target" | "start" | "band" | "form" | null
	>(null);
	const targetInputRef = useRef<HTMLInputElement>(null);
	const focusApplied = useRef(false);
	// Touch and coarse pointers would open the keyboard immediately, so only
	// autofocus on precise pointers. useMediaQuery starts false during SSR.
	const finePointer = useMediaQuery("(pointer: fine)");

	useEffect(() => {
		if (!finePointer || focusApplied.current) {
			return;
		}
		focusApplied.current = true;
		targetInputRef.current?.focus();
	}, [finePointer]);

	const target = parseDecimalInput(targetWeight);
	const days = targetDate ? daysBetweenIso(todayIso(), targetDate) : null;
	const rateKgPerWeek =
		currentWeightKg !== undefined &&
		target !== null &&
		target > 0 &&
		days !== null &&
		days > 0
			? Math.abs(fromDisplay(target, unit) - currentWeightKg) / (days / 7)
			: null;

	// Ignore weights below the minimum: they are usually still being typed.
	const targetKg = target === null ? null : fromDisplay(target, unit);
	const typedStart = parseDecimalInput(startWeight);
	const typedStartKg =
		typedStart === null ? null : fromDisplay(typedStart, unit);
	const referenceKg =
		typedStartKg !== null && typedStartKg >= MIN_WEIGHT_KG
			? typedStartKg
			: currentWeightKg;
	const suggestedType =
		targetKg !== null && targetKg >= MIN_WEIGHT_KG && referenceKg !== undefined
			? suggestGoalType(type, targetKg, referenceKg)
			: null;

	const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);
		setErrorField(null);

		if (target === null) {
			setErrorField("target");
			setError(m.target_required({ unit: unitSymbol(unit) }));
			return;
		}

		let start: number | null = null;
		if (startWeight.trim()) {
			start = parseDecimalInput(startWeight);
			if (start === null) {
				setErrorField("start");
				setError(m.invalid_start({ unit: unitSymbol(unit) }));
				return;
			}
		}

		let bandKg: number | null = null;
		if (type === "MAINTAIN" && band.trim()) {
			const bandValue = parseDecimalInput(band);
			if (bandValue === null) {
				setErrorField("band");
				setError(
					m.band_min({
						min: formatNumber(toDisplay(0.1, unit)),
						unit: unitSymbol(unit),
					}),
				);
				return;
			}
			bandKg = fromDisplay(bandValue, unit);
		}

		const parsed = upsertGoalSchema.safeParse({
			targetWeightKg: fromDisplay(target, unit),
			startWeightKg: start === null ? null : fromDisplay(start, unit),
			targetDate: targetDate || null,
			type,
			bandKg,
		});

		if (!parsed.success) {
			const issue = parsed.error.issues[0];
			const field = issue?.path[0];
			setErrorField(
				field === "targetWeightKg"
					? "target"
					: field === "startWeightKg"
						? "start"
						: field === "bandKg"
							? "band"
							: "form",
			);
			setError(
				localizeValidationMessage(issue?.message ?? m.check_goal(), unit),
			);
			return;
		}

		try {
			await onSubmit(parsed.data);
		} catch (submitError) {
			setErrorField("form");
			setError(
				submitError instanceof Error
					? localizeValidationMessage(submitError.message, unit)
					: m.unable_save(),
			);
		}
	};

	return (
		<form className="space-y-4" onSubmit={handleSubmit} noValidate>
			<div className="space-y-2">
				<p className="text-sm font-medium">{m.goal_type_label()}</p>
				<ToggleGroup
					type="single"
					size="sm"
					value={type}
					onValueChange={(next) => {
						if (next === "CUT" || next === "BULK" || next === "MAINTAIN") {
							setType(next);
						}
					}}
					aria-label={m.goal_type_label()}
				>
					{GOAL_TYPES.map((item) => (
						<ToggleGroupItem key={item.value} value={item.value}>
							{item.label()}
						</ToggleGroupItem>
					))}
				</ToggleGroup>
			</div>

			<div className="space-y-2">
				<Label htmlFor="goal-target">
					{m.goal_target_weight({ unit: unitSymbol(unit) })}
				</Label>
				<Input
					ref={targetInputRef}
					id="goal-target"
					type="text"
					inputMode="decimal"
					value={targetWeight}
					onChange={(event) => setTargetWeight(event.target.value)}
					aria-invalid={errorField === "target"}
					aria-describedby={errorField === "target" ? "goal-error" : undefined}
				/>
				{suggestedType ? (
					<div className="flex flex-wrap items-center gap-2">
						<output className="text-sm text-amber-700 dark:text-amber-400">
							{suggestedType === "BULK"
								? m.goal_direction_hint_bulk()
								: m.goal_direction_hint_cut()}
						</output>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => setType(suggestedType)}
						>
							{m.goal_direction_switch({
								type:
									suggestedType === "BULK"
										? m.goal_type_bulk()
										: m.goal_type_cut(),
							})}
						</Button>
					</div>
				) : null}
			</div>

			{type === "MAINTAIN" ? (
				<div className="space-y-2">
					<Label htmlFor="goal-band">
						{m.goal_band({ unit: unitSymbol(unit) })}
					</Label>
					<Input
						id="goal-band"
						type="text"
						inputMode="decimal"
						value={band}
						onChange={(event) => setBand(event.target.value)}
						aria-invalid={errorField === "band"}
						aria-describedby={
							errorField === "band"
								? "goal-band-hint goal-error"
								: "goal-band-hint"
						}
					/>
					<p id="goal-band-hint" className="text-xs text-muted-foreground">
						{m.goal_band_hint()}
					</p>
				</div>
			) : null}

			<div className="space-y-2">
				<Label htmlFor="goal-start">
					{m.goal_start_weight({ unit: unitSymbol(unit) })}
				</Label>
				<Input
					id="goal-start"
					type="text"
					inputMode="decimal"
					value={startWeight}
					onChange={(event) => setStartWeight(event.target.value)}
					aria-invalid={errorField === "start"}
					aria-describedby={
						errorField === "start"
							? "goal-start-hint goal-error"
							: "goal-start-hint"
					}
				/>
				<p id="goal-start-hint" className="text-xs text-muted-foreground">
					{m.goal_start_helper()}
				</p>
			</div>

			<div className="flex items-end gap-2">
				<div className="flex-1">
					<DatePickerField
						id="goal-date"
						label={m.goal_target_date()}
						value={targetDate}
						onChange={setTargetDate}
						minDate={todayIso()}
						maxDate={null}
					/>
				</div>
				{targetDate ? (
					<Button
						type="button"
						variant="ghost"
						size="sm"
						aria-label={m.clear_target_date()}
						onClick={() => setTargetDate("")}
					>
						{m.clear()}
					</Button>
				) : null}
			</div>

			{rateKgPerWeek !== null && days !== null && days > 0 ? (
				<p
					className={
						rateKgPerWeek > 1
							? "text-sm text-amber-700 dark:text-amber-400"
							: "text-sm text-muted-foreground"
					}
				>
					{m.rate_hint({
						value: `${formatNumber(toDisplay(rateKgPerWeek, unit))} ${unitSymbol(unit)}`,
					})}
					{rateKgPerWeek > 1 ? ` ${m.rate_warning()}` : ""}
				</p>
			) : null}

			{error ? (
				<p id="goal-error" role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}

			<div className="flex flex-wrap justify-end gap-2">
				{onCancel ? (
					<Button type="button" variant="ghost" onClick={onCancel}>
						{m.cancel()}
					</Button>
				) : null}
				<Button type="submit" disabled={isSubmitting}>
					{isSubmitting ? m.saving() : submitLabel}
				</Button>
			</div>
		</form>
	);
}

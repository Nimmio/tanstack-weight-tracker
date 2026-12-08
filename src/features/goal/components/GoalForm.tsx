import { useState } from "react";
import { DatePickerField } from "#/components/DatePickerField";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import type { WeightUnit } from "#/features/settings/schemas";
import { parseIsoDate, todayIso } from "#/lib/dates";
import { formatNumber } from "#/lib/format";
import { fromDisplay, toDisplay, unitSymbol } from "#/lib/units";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { type UpsertGoalInput, upsertGoalSchema } from "../schemas";

type GoalFormProps = {
	unit: WeightUnit;
	initialValues?: {
		targetWeightKg?: number;
		startWeightKg?: number | null;
		targetDate?: string | null;
	};
	defaultStartWeightKg?: number;
	currentWeightKg?: number;
	isSubmitting?: boolean;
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
	onSubmit,
	onCancel,
}: GoalFormProps) {
	const [targetWeight, setTargetWeight] = useState(
		initialValues?.targetWeightKg !== undefined
			? String(toDisplay(initialValues.targetWeightKg, unit))
			: "",
	);
	const [startWeight, setStartWeight] = useState(() => {
		const start = initialValues?.startWeightKg ?? defaultStartWeightKg;
		return start === undefined || start === null
			? ""
			: String(toDisplay(start, unit));
	});
	const [targetDate, setTargetDate] = useState(initialValues?.targetDate ?? "");
	const [error, setError] = useState<string | null>(null);

	const target = Number(targetWeight.replace(",", "."));
	const days = targetDate
		? Math.ceil(
				(parseIsoDate(targetDate).getTime() -
					parseIsoDate(todayIso()).getTime()) /
					(24 * 60 * 60 * 1000),
			)
		: null;
	const rateKgPerWeek =
		currentWeightKg !== undefined &&
		Number.isFinite(target) &&
		target > 0 &&
		days !== null &&
		days > 0
			? Math.abs(fromDisplay(target, unit) - currentWeightKg) / (days / 7)
			: null;

	const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);

		if (!targetWeight.trim() || !Number.isFinite(target)) {
			setError(m.target_required({ unit: unitSymbol(unit) }));
			return;
		}

		let start: number | null = null;
		if (startWeight.trim()) {
			start = Number(startWeight.replace(",", "."));
			if (!Number.isFinite(start)) {
				setError(m.invalid_start({ unit: unitSymbol(unit) }));
				return;
			}
		}

		const parsed = upsertGoalSchema.safeParse({
			targetWeightKg: fromDisplay(target, unit),
			startWeightKg: start === null ? null : fromDisplay(start, unit),
			targetDate: targetDate || null,
		});

		if (!parsed.success) {
			setError(
				localizeValidationMessage(
					parsed.error.issues[0]?.message ?? m.check_goal(),
				),
			);
			return;
		}

		try {
			await onSubmit(parsed.data);
		} catch (submitError) {
			setError(
				submitError instanceof Error
					? localizeValidationMessage(submitError.message)
					: m.unable_save(),
			);
		}
	};

	return (
		<form className="space-y-4" onSubmit={handleSubmit} noValidate>
			<div className="space-y-2">
				<Label htmlFor="goal-target">
					{m.goal_target_weight({ unit: unitSymbol(unit) })}
				</Label>
				<Input
					id="goal-target"
					type="number"
					inputMode="decimal"
					step="0.1"
					autoFocus
					value={targetWeight}
					onChange={(event) => setTargetWeight(event.target.value)}
				/>
			</div>

			<div className="space-y-2">
				<Label htmlFor="goal-start">
					{m.goal_start_weight({ unit: unitSymbol(unit) })}
				</Label>
				<Input
					id="goal-start"
					type="number"
					inputMode="decimal"
					step="0.1"
					value={startWeight}
					onChange={(event) => setStartWeight(event.target.value)}
					aria-describedby="goal-start-hint"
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
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}

			<div className="flex justify-end gap-2">
				{onCancel ? (
					<Button type="button" variant="ghost" onClick={onCancel}>
						{m.cancel()}
					</Button>
				) : null}
				<Button type="submit" disabled={isSubmitting}>
					{isSubmitting ? m.saving() : m.save_goal()}
				</Button>
			</div>
		</form>
	);
}

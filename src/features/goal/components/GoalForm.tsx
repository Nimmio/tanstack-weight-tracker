import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { Calendar } from "#/components/ui/calendar";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import type { WeightUnit } from "#/features/settings/schemas";
import { formatIsoDate, parseIsoDate } from "#/lib/dates";
import { fromDisplay, toDisplay, unitSymbol } from "#/lib/units";
import { type UpsertGoalInput, upsertGoalSchema } from "../schemas";

type GoalFormProps = {
	unit: WeightUnit;
	initialValues?: {
		targetWeightKg?: number;
		startWeightKg?: number | null;
		targetDate?: string | null;
	};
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
 * @param props.isSubmitting - Disables controls during a mutation.
 * @param props.onSubmit - Receives validated kilograms.
 * @param props.onCancel - Optional cancel handler.
 * @returns The goal form.
 */
export function GoalForm({
	unit,
	initialValues,
	isSubmitting = false,
	onSubmit,
	onCancel,
}: GoalFormProps) {
	const [targetWeight, setTargetWeight] = useState(
		initialValues?.targetWeightKg !== undefined
			? String(toDisplay(initialValues.targetWeightKg, unit))
			: "",
	);
	const [startWeight, setStartWeight] = useState(
		initialValues?.startWeightKg !== undefined &&
			initialValues.startWeightKg !== null
			? String(toDisplay(initialValues.startWeightKg, unit))
			: "",
	);
	const [targetDate, setTargetDate] = useState(initialValues?.targetDate ?? "");
	const [calendarOpen, setCalendarOpen] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);

		const target = Number(targetWeight.replace(",", "."));
		if (!targetWeight.trim() || !Number.isFinite(target)) {
			setError(`Enter a target weight in ${unitSymbol(unit)}`);
			return;
		}

		let start: number | null = null;
		if (startWeight.trim()) {
			start = Number(startWeight.replace(",", "."));
			if (!Number.isFinite(start)) {
				setError(`Enter a valid start weight in ${unitSymbol(unit)}`);
				return;
			}
		}

		const parsed = upsertGoalSchema.safeParse({
			targetWeightKg: fromDisplay(target, unit),
			startWeightKg: start === null ? null : fromDisplay(start, unit),
			targetDate: targetDate || null,
		});

		if (!parsed.success) {
			setError(parsed.error.issues[0]?.message ?? "Check the goal values");
			return;
		}

		try {
			await onSubmit(parsed.data);
		} catch (submitError) {
			setError(
				submitError instanceof Error ? submitError.message : "Unable to save",
			);
		}
	};

	return (
		<form className="space-y-4" onSubmit={handleSubmit} noValidate>
			<div className="space-y-2">
				<Label htmlFor="goal-target">Target weight ({unitSymbol(unit)})</Label>
				<Input
					id="goal-target"
					type="number"
					inputMode="decimal"
					step="0.1"
					value={targetWeight}
					onChange={(event) => setTargetWeight(event.target.value)}
				/>
			</div>

			<div className="space-y-2">
				<Label htmlFor="goal-start">
					Start weight ({unitSymbol(unit)}, optional)
				</Label>
				<Input
					id="goal-start"
					type="number"
					inputMode="decimal"
					step="0.1"
					value={startWeight}
					onChange={(event) => setStartWeight(event.target.value)}
				/>
			</div>

			<div className="space-y-2">
				<Label htmlFor="goal-date">Target date (optional)</Label>
				<div className="flex gap-2">
					<Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
						<PopoverTrigger asChild>
							<Button
								id="goal-date"
								type="button"
								variant="outline"
								className="flex-1 justify-start text-left font-normal"
							>
								<CalendarDays className="size-4" aria-hidden="true" />
								{targetDate
									? parseIsoDate(targetDate).toLocaleDateString(undefined, {
											year: "numeric",
											month: "long",
											day: "numeric",
										})
									: "Pick a date"}
							</Button>
						</PopoverTrigger>
						<PopoverContent className="w-auto p-0" align="start">
							<Calendar
								mode="single"
								selected={targetDate ? parseIsoDate(targetDate) : undefined}
								onSelect={(next) => {
									setTargetDate(next ? formatIsoDate(next) : "");
									setCalendarOpen(false);
								}}
								autoFocus
							/>
						</PopoverContent>
					</Popover>
					{targetDate ? (
						<Button
							type="button"
							variant="ghost"
							onClick={() => setTargetDate("")}
						>
							Clear
						</Button>
					) : null}
				</div>
			</div>

			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}

			<div className="flex justify-end gap-2">
				{onCancel ? (
					<Button type="button" variant="ghost" onClick={onCancel}>
						Cancel
					</Button>
				) : null}
				<Button type="submit" disabled={isSubmitting}>
					{isSubmitting ? "Saving..." : "Save goal"}
				</Button>
			</div>
		</form>
	);
}

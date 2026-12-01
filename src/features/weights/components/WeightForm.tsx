import { CalendarDays } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import { Calendar } from "#/components/ui/calendar";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { Textarea } from "#/components/ui/textarea";
import type { WeightUnit } from "#/features/settings/schemas";
import { formatIsoDate, parseIsoDate, todayIso } from "#/lib/dates";
import { fromDisplay, toDisplay, unitSymbol } from "#/lib/units";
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
 * @param props.submitLabel - Label for the submit button.
 * @param props.isSubmitting - Disables controls while a mutation runs.
 * @param props.onSubmit - Receives validated kilograms and a plain date.
 * @param props.onCancel - Optional cancel handler.
 * @returns The weight form.
 */
export function WeightForm({
	unit,
	initialValues,
	submitLabel = "Save weight",
	isSubmitting = false,
	onSubmit,
	onCancel,
	enablePhoto = false,
}: WeightFormProps) {
	const [date, setDate] = useState(initialValues?.date ?? todayIso());
	const [weight, setWeight] = useState(
		initialValues?.weightKg !== undefined
			? String(toDisplay(initialValues.weightKg, unit))
			: "",
	);
	const [note, setNote] = useState(initialValues?.note ?? "");
	const [error, setError] = useState<string | null>(null);
	const [calendarOpen, setCalendarOpen] = useState(false);
	const [photoFile, setPhotoFile] = useState<File | null>(null);
	const [photoPreview, setPhotoPreview] = useState<string | null>(null);

	useEffect(() => {
		return () => {
			if (photoPreview) {
				URL.revokeObjectURL(photoPreview);
			}
		};
	}, [photoPreview]);

	const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);

		const numericWeight = Number(weight.replace(",", "."));
		if (!weight.trim() || !Number.isFinite(numericWeight)) {
			setError(`Enter a weight in ${unitSymbol(unit)}`);
			return;
		}

		let weightKg: number;
		try {
			weightKg = fromDisplay(numericWeight, unit);
		} catch (conversionError) {
			setError(
				conversionError instanceof Error
					? conversionError.message
					: "Enter a valid weight",
			);
			return;
		}

		const parsed = createWeightSchema.safeParse({
			date,
			weightKg,
			note: note.trim() || undefined,
		});

		if (!parsed.success) {
			setError(parsed.error.issues[0]?.message ?? "Check the form values");
			return;
		}

		try {
			await onSubmit({ ...parsed.data, photoFile: photoFile ?? undefined });
		} catch (submitError) {
			setError(
				submitError instanceof Error ? submitError.message : "Unable to save",
			);
		}
	};

	return (
		<form className="space-y-4" onSubmit={handleSubmit} noValidate>
			<div className="space-y-2">
				<Label htmlFor="weight-date">Date</Label>
				<Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
					<PopoverTrigger asChild>
						<Button
							id="weight-date"
							type="button"
							variant="outline"
							className="w-full justify-start text-left font-normal"
						>
							<CalendarDays className="size-4" aria-hidden="true" />
							{parseIsoDate(date).toLocaleDateString(undefined, {
								year: "numeric",
								month: "long",
								day: "numeric",
							})}
						</Button>
					</PopoverTrigger>
					<PopoverContent className="w-auto p-0" align="start">
						<Calendar
							mode="single"
							selected={parseIsoDate(date)}
							onSelect={(next) => {
								if (next) {
									setDate(formatIsoDate(next));
									setCalendarOpen(false);
								}
							}}
							disabled={{ after: parseIsoDate(todayIso()) }}
							autoFocus
						/>
					</PopoverContent>
				</Popover>
			</div>

			<div className="space-y-2">
				<Label htmlFor="weight-value">Weight ({unitSymbol(unit)})</Label>
				<Input
					id="weight-value"
					type="number"
					inputMode="decimal"
					step="0.1"
					min="0"
					value={weight}
					onChange={(event) => setWeight(event.target.value)}
					aria-invalid={Boolean(error)}
					aria-describedby={error ? "weight-error" : undefined}
				/>
			</div>

			{enablePhoto ? (
				<div className="space-y-2">
					<Label htmlFor="weight-photo">Progress photo (optional)</Label>
					<Input
						id="weight-photo"
						type="file"
						accept="image/jpeg,image/png,image/webp,image/heic"
						onChange={(event) => {
							const file = event.target.files?.[0] ?? null;
							setPhotoFile(file);
							setPhotoPreview(file ? URL.createObjectURL(file) : null);
						}}
					/>
					{photoPreview ? (
						<img
							src={photoPreview}
							alt="Selected progress preview"
							className="max-h-40 w-full rounded-md object-cover"
						/>
					) : null}
				</div>
			) : null}

			<div className="space-y-2">
				<Label htmlFor="weight-note">Note (optional)</Label>
				<Textarea
					id="weight-note"
					value={note}
					maxLength={500}
					rows={3}
					onChange={(event) => setNote(event.target.value)}
				/>
			</div>

			{error ? (
				<p id="weight-error" role="alert" className="text-sm text-destructive">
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
					{isSubmitting ? "Saving..." : submitLabel}
				</Button>
			</div>
		</form>
	);
}

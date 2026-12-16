import { CalendarDays } from "lucide-react";
import { useState } from "react";
import type { Matcher } from "react-day-picker";
import { Button } from "#/components/ui/button";
import { Calendar } from "#/components/ui/calendar";
import { Label } from "#/components/ui/label";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { formatIsoDate, parseIsoDate, todayIso } from "#/lib/dates";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";

type DatePickerFieldProps = {
	id: string;
	label: string;
	value: string;
	onChange: (value: string) => void;
	minDate?: string;
	/** Latest selectable date, defaults to today. Pass `null` for no limit. */
	maxDate?: string | null;
};

/**
 * Labelled calendar button used for plain `YYYY-MM-DD` dates.
 *
 * @param props.id - Input id used by the label.
 * @param props.label - Visible field label.
 * @param props.value - The selected plain date, or an empty string.
 * @param props.onChange - Called with the new plain date.
 * @param props.minDate - Earliest selectable date.
 * @param props.maxDate - Latest selectable date, defaults to today. `null` allows any future date.
 * @returns The date picker field.
 */
export function DatePickerField({
	id,
	label,
	value,
	onChange,
	minDate,
	maxDate,
}: DatePickerFieldProps) {
	const [open, setOpen] = useState(false);

	const disabled: Matcher[] = [];
	if (minDate) {
		disabled.push({ before: parseIsoDate(minDate) });
	}
	if (maxDate !== null) {
		disabled.push({ after: parseIsoDate(maxDate ?? todayIso()) });
	}

	return (
		<div className="space-y-2">
			<Label htmlFor={id}>{label}</Label>
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger asChild>
					<Button
						id={id}
						type="button"
						variant="outline"
						className="w-full justify-start text-left font-normal"
					>
						<CalendarDays className="size-4" aria-hidden="true" />
						{value ? formatDate(value, "long") : m.pick_date()}
					</Button>
				</PopoverTrigger>
				<PopoverContent className="z-[60] w-auto p-0" align="start">
					<Calendar
						mode="single"
						defaultMonth={value ? parseIsoDate(value) : undefined}
						selected={value ? parseIsoDate(value) : undefined}
						onSelect={(next) => {
							if (next) {
								onChange(formatIsoDate(next));
								setOpen(false);
							}
						}}
						disabled={disabled}
						autoFocus
					/>
				</PopoverContent>
			</Popover>
		</div>
	);
}

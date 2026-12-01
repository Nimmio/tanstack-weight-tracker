import { CalendarDays } from "lucide-react";
import { useState } from "react";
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
	maxDate?: string;
};

/**
 * Labelled calendar button used for plain `YYYY-MM-DD` dates.
 *
 * @param props.id - Input id used by the label.
 * @param props.label - Visible field label.
 * @param props.value - The selected plain date, or an empty string.
 * @param props.onChange - Called with the new plain date.
 * @param props.maxDate - Latest selectable date, defaults to today.
 * @returns The date picker field.
 */
export function DatePickerField({
	id,
	label,
	value,
	onChange,
	maxDate,
}: DatePickerFieldProps) {
	const [open, setOpen] = useState(false);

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
				<PopoverContent className="w-auto p-0" align="start">
					<Calendar
						mode="single"
						selected={value ? parseIsoDate(value) : undefined}
						onSelect={(next) => {
							if (next) {
								onChange(formatIsoDate(next));
								setOpen(false);
							}
						}}
						disabled={{ after: parseIsoDate(maxDate ?? todayIso()) }}
						autoFocus
					/>
				</PopoverContent>
			</Popover>
		</div>
	);
}

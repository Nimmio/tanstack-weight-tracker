import { CalendarDays } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import type { Matcher } from "react-day-picker";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { Skeleton } from "#/components/ui/skeleton";
import { formatIsoDate, parseIsoDate, todayIso } from "#/lib/dates";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";

// react-day-picker and date-fns formatting are sizeable; load them on the
// first calendar open instead of with every page that renders a date field.
const Calendar = lazy(() =>
	import("#/components/ui/calendar").then((module) => ({
		default: module.Calendar,
	})),
);

type DatePickerFieldProps = {
	id: string;
	label: string;
	value: string;
	onChange: (value: string) => void;
	minDate?: string;
	/** Latest selectable date, defaults to today. Pass `null` for no limit. */
	maxDate?: string | null;
	/** Marks the field as invalid for assistive technology. */
	invalid?: boolean;
	/** Ids of hint or error elements describing the field. */
	describedBy?: string;
	/** Length of the shown date, defaults to `long`. */
	dateStyle?: "long" | "medium";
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
 * @param props.invalid - Whether the current value failed validation.
 * @param props.describedBy - Space-separated ids of hint or error text.
 * @param props.dateStyle - Length of the shown date, `medium` for narrow rows.
 * @returns The date picker field.
 */
export function DatePickerField({
	id,
	label,
	value,
	onChange,
	minDate,
	maxDate,
	invalid = false,
	describedBy,
	dateStyle = "long",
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
						aria-invalid={invalid || undefined}
						aria-describedby={describedBy}
					>
						<CalendarDays className="size-4" aria-hidden="true" />
						{value ? formatDate(value, dateStyle) : m.pick_date()}
					</Button>
				</PopoverTrigger>
				<PopoverContent className="z-[60] w-auto p-0" align="start">
					<Suspense fallback={<Skeleton className="h-[280px] w-[280px]" />}>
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
					</Suspense>
				</PopoverContent>
			</Popover>
		</div>
	);
}

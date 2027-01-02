import { DatePickerField } from "#/components/DatePickerField";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { todayIso } from "#/lib/dates";
import { m } from "#/paraglide/messages";
import type { AngleValue } from "../hooks/use-photo-edit-form";

type PhotoEditFormProps = {
	dateValue: string;
	angleValue: AngleValue;
	noteValue: string;
	saving: boolean;
	onDateChange: (value: string) => void;
	onAngleChange: (value: AngleValue) => void;
	onNoteChange: (value: string) => void;
	onSave: () => void;
	onCancel: () => void;
};

/**
 * Inline edit form for a lightbox photo: date, angle, and note.
 *
 * @param props - Current field values and change/save/cancel handlers.
 * @returns The edit form fields and action buttons.
 */
export function PhotoEditForm({
	dateValue,
	angleValue,
	noteValue,
	saving,
	onDateChange,
	onAngleChange,
	onNoteChange,
	onSave,
	onCancel,
}: PhotoEditFormProps) {
	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-end gap-2">
				<DatePickerField
					id="photo-date"
					label={m.new_date()}
					value={dateValue}
					onChange={onDateChange}
					maxDate={todayIso()}
				/>
				<Button
					type="button"
					size="sm"
					disabled={saving || !dateValue}
					onClick={onSave}
				>
					{saving ? m.saving() : m.save()}
				</Button>
				<Button type="button" variant="ghost" size="sm" onClick={onCancel}>
					{m.cancel()}
				</Button>
			</div>
			<div className="space-y-2">
				<p className="text-sm font-medium">{m.photo_angle_label()}</p>
				<ToggleGroup
					type="single"
					size="sm"
					value={angleValue}
					onValueChange={(next) => {
						if (
							next === "NONE" ||
							next === "FRONT" ||
							next === "SIDE" ||
							next === "BACK"
						) {
							onAngleChange(next);
						}
					}}
					aria-label={m.photo_angle_label()}
					className="flex flex-wrap gap-1"
				>
					<ToggleGroupItem
						value="NONE"
						aria-label={m.photo_angle_untagged()}
						className="min-h-10"
					>
						{m.photo_angle_none_short()}
					</ToggleGroupItem>
					<ToggleGroupItem value="FRONT" className="min-h-10">
						{m.photo_angle_front()}
					</ToggleGroupItem>
					<ToggleGroupItem value="SIDE" className="min-h-10">
						{m.photo_angle_side()}
					</ToggleGroupItem>
					<ToggleGroupItem value="BACK" className="min-h-10">
						{m.photo_angle_back()}
					</ToggleGroupItem>
				</ToggleGroup>
			</div>
			<div className="space-y-2">
				<Label htmlFor="photo-edit-note">{m.note_optional()}</Label>
				<Input
					id="photo-edit-note"
					value={noteValue}
					onChange={(event) => onNoteChange(event.target.value)}
					maxLength={200}
				/>
			</div>
		</div>
	);
}

import { CalendarDays, ImagePlus } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { Calendar } from "#/components/ui/calendar";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { formatIsoDate, parseIsoDate, todayIso } from "#/lib/dates";
import { m } from "#/paraglide/messages";
import { PhotoUploader } from "./PhotoUploader";

/**
 * Header dialog for uploading a photo without a weight entry. The date defaults
 * to today and cannot be in the future.
 *
 * @returns The add-photo trigger and dialog.
 */
export function AddPhotoDialog() {
	const [open, setOpen] = useState(false);
	const [takenOn, setTakenOn] = useState(todayIso());
	const [calendarOpen, setCalendarOpen] = useState(false);

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button type="button" variant="outline" size="sm">
					<ImagePlus className="size-4" aria-hidden="true" />
					{m.add_photo()}
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{m.add_photo()}</DialogTitle>
					<DialogDescription>
						Upload a progress photo on its own or alongside a weight entry.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-2">
					<p className="text-sm font-medium">Photo date</p>
					<Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
						<PopoverTrigger asChild>
							<Button
								type="button"
								variant="outline"
								className="w-full justify-start text-left font-normal"
							>
								<CalendarDays className="size-4" aria-hidden="true" />
								{parseIsoDate(takenOn).toLocaleDateString(undefined, {
									year: "numeric",
									month: "long",
									day: "numeric",
								})}
							</Button>
						</PopoverTrigger>
						<PopoverContent className="w-auto p-0" align="start">
							<Calendar
								mode="single"
								selected={parseIsoDate(takenOn)}
								onSelect={(next) => {
									if (next) {
										setTakenOn(formatIsoDate(next));
										setCalendarOpen(false);
									}
								}}
								disabled={{ after: parseIsoDate(todayIso()) }}
								autoFocus
							/>
						</PopoverContent>
					</Popover>
				</div>

				<PhotoUploader
					takenOn={takenOn}
					onUploaded={() => {
						setOpen(false);
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}

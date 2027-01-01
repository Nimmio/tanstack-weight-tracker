import { CalendarDays, Trash2 } from "lucide-react";
import { Button } from "#/components/ui/button";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { m } from "#/paraglide/messages";

type PhotoLightboxToolbarProps = {
	onChangeDate: () => void;
	/** Receives the delete trigger so focus can return to it on cancel. */
	onDelete: (trigger: HTMLElement) => void;
};

/**
 * View-mode actions below the lightbox photo: edit and delete.
 *
 * @param props - Action handlers for changing the date or deleting.
 * @returns The toolbar buttons with tooltips.
 */
export function PhotoLightboxToolbar({
	onChangeDate,
	onDelete,
}: PhotoLightboxToolbarProps) {
	return (
		<TooltipProvider>
			<div className="flex items-center justify-between gap-2">
				<Tooltip>
					<TooltipTrigger asChild>
						<Button
							type="button"
							variant="outline"
							size="icon"
							aria-label={m.change_date()}
							onClick={onChangeDate}
						>
							<CalendarDays className="size-4" aria-hidden="true" />
						</Button>
					</TooltipTrigger>
					<TooltipContent>{m.change_date()}</TooltipContent>
				</Tooltip>
				<Tooltip>
					<TooltipTrigger asChild>
						<Button
							type="button"
							variant="destructive"
							size="icon"
							aria-label={m.delete_photo()}
							onClick={(event) => onDelete(event.currentTarget)}
						>
							<Trash2 className="size-4" aria-hidden="true" />
						</Button>
					</TooltipTrigger>
					<TooltipContent>{m.delete_photo()}</TooltipContent>
				</Tooltip>
			</div>
		</TooltipProvider>
	);
}

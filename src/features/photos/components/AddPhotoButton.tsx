import { ImagePlus } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages";
import { AddPhotoDialog } from "./AddPhotoDialog";

/**
 * Standalone "Add photo" button that owns its dialog.
 *
 * @returns The button and its add-photo dialog.
 */
export function AddPhotoButton() {
	const [open, setOpen] = useState(false);

	return (
		<>
			<Button type="button" size="sm" onClick={() => setOpen(true)}>
				<ImagePlus className="size-4" aria-hidden="true" />
				{m.add_photo()}
			</Button>
			<AddPhotoDialog open={open} onOpenChange={setOpen} />
		</>
	);
}

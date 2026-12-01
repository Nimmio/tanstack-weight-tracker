import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages";
import { QuickAddWeight } from "./QuickAddWeight";

/**
 * Standalone "Add weight" button for empty states outside the header.
 *
 * @returns The button and its quick-add flow.
 */
export function AddWeightButton() {
	const [open, setOpen] = useState(false);

	return (
		<>
			<Button type="button" size="sm" onClick={() => setOpen(true)}>
				<Plus className="size-4" aria-hidden="true" />
				{m.add_weight()}
			</Button>
			<QuickAddWeight open={open} onOpenChange={setOpen} />
		</>
	);
}

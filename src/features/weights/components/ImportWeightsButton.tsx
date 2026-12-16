import { Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages";
import { ImportWeightsDialog } from "./ImportWeightsDialog";

/**
 * History-page button that opens the CSV import flow.
 *
 * @returns The import button and its dialog.
 */
export function ImportWeightsButton() {
	const [open, setOpen] = useState(false);

	return (
		<>
			<Button
				type="button"
				variant="outline"
				size="sm"
				onClick={() => setOpen(true)}
			>
				<Upload className="size-4" aria-hidden="true" />
				{m.import_csv()}
			</Button>
			<ImportWeightsDialog open={open} onOpenChange={setOpen} />
		</>
	);
}

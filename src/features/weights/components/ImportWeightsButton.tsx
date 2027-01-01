import { Upload } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages";

// The CSV parser and dialog only matter while importing, not on page load.
const ImportWeightsDialog = lazy(() =>
	import("./ImportWeightsDialog").then((module) => ({
		default: module.ImportWeightsDialog,
	})),
);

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
			{open ? (
				<Suspense fallback={null}>
					<ImportWeightsDialog open onOpenChange={setOpen} />
				</Suspense>
			) : null}
		</>
	);
}

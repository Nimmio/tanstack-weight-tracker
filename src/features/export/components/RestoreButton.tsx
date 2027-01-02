import { Upload } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages";

// The ZIP reader and dialog only matter while restoring, not on page load.
const RestoreDialog = lazy(() =>
	import("./RestoreDialog").then((module) => ({
		default: module.RestoreDialog,
	})),
);

/**
 * Settings button that opens the restore flow.
 *
 * @returns The button and its dialog.
 */
export function RestoreButton() {
	const [open, setOpen] = useState(false);

	return (
		<>
			<Button type="button" variant="outline" onClick={() => setOpen(true)}>
				<Upload className="size-4" aria-hidden="true" />
				{m.restore_action()}
			</Button>
			{open ? (
				<Suspense fallback={null}>
					<RestoreDialog open onOpenChange={setOpen} />
				</Suspense>
			) : null}
		</>
	);
}

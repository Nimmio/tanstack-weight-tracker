import { ImagePlus, Plus, Scale } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuShortcut,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { AddPhotoDialog } from "#/features/photos/components/AddPhotoDialog";
import { QuickAddWeight } from "#/features/weights/components/QuickAddWeight";
import { m } from "#/paraglide/messages";

/**
 * Single header action that opens either the weight or the photo flow. The
 * "W" and "P" shortcuts are ignored while typing or while a dialog is open.
 *
 * @returns The add button and both controlled dialogs.
 */
export function AddMenu() {
	const [weightOpen, setWeightOpen] = useState(false);
	const [photoOpen, setPhotoOpen] = useState(false);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey) {
				return;
			}

			const target = event.target as HTMLElement | null;
			const isTyping =
				target?.tagName === "INPUT" ||
				target?.tagName === "TEXTAREA" ||
				target?.tagName === "SELECT" ||
				target?.isContentEditable;
			const hasOpenDialog = Boolean(
				document.querySelector('[role="dialog"], [role="alertdialog"]'),
			);

			if (isTyping || hasOpenDialog) {
				return;
			}

			const key = event.key.toLowerCase();
			if (key === "w") {
				event.preventDefault();
				setWeightOpen(true);
			}
			if (key === "p") {
				event.preventDefault();
				setPhotoOpen(true);
			}
		};

		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button type="button" size="sm">
						<Plus className="size-4" aria-hidden="true" />
						{m.add()}
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="w-48">
					<DropdownMenuItem onSelect={() => setWeightOpen(true)}>
						<Scale className="size-4" aria-hidden="true" />
						{m.add_weight()}
						<DropdownMenuShortcut>W</DropdownMenuShortcut>
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => setPhotoOpen(true)}>
						<ImagePlus className="size-4" aria-hidden="true" />
						{m.add_photo()}
						<DropdownMenuShortcut>P</DropdownMenuShortcut>
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>

			<QuickAddWeight open={weightOpen} onOpenChange={setWeightOpen} />
			<AddPhotoDialog open={photoOpen} onOpenChange={setPhotoOpen} />
		</>
	);
}

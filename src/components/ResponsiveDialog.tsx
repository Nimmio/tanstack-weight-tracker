import type { ReactNode } from "react";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
} from "#/components/ui/drawer";
import { useMediaQuery } from "#/hooks/use-media-query";

type ResponsiveDialogProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: string;
	children: ReactNode;
	contentClassName?: string;
};

/**
 * Dialog on desktop and bottom drawer on phones.
 *
 * @param props.open - Whether the surface is visible.
 * @param props.onOpenChange - Called when the surface opens or closes.
 * @param props.title - The surface heading.
 * @param props.description - Optional supporting copy.
 * @param props.children - The surface body.
 * @param props.contentClassName - Extra classes for the desktop dialog.
 * @returns A dialog or drawer with shared content.
 */
export function ResponsiveDialog({
	open,
	onOpenChange,
	title,
	description,
	children,
	contentClassName,
}: ResponsiveDialogProps) {
	const isDesktop = useMediaQuery("(min-width: 768px)");

	if (isDesktop) {
		return (
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent className={contentClassName}>
					<DialogHeader>
						<DialogTitle>{title}</DialogTitle>
						{description ? (
							<DialogDescription>{description}</DialogDescription>
						) : null}
					</DialogHeader>
					{children}
				</DialogContent>
			</Dialog>
		);
	}

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerContent>
				<DrawerHeader>
					<DrawerTitle>{title}</DrawerTitle>
					{description ? (
						<DrawerDescription>{description}</DrawerDescription>
					) : null}
				</DrawerHeader>
				<div className="max-h-[85vh] overflow-y-auto px-4 pb-4">{children}</div>
			</DrawerContent>
		</Drawer>
	);
}

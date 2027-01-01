import { ImagePlus, Plus, Scale } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { MOBILE_TAB_BAR_CONTENT_CLASS } from "#/components/MobileTabBar";
import { Button } from "#/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuShortcut,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages";

// Dialogs and the date picker they embed are only needed once the user opens
// one of the add flows, so keep them out of the initial bundle.
const QuickAddWeight = lazy(() =>
	import("#/features/weights/components/QuickAddWeight").then((module) => ({
		default: module.QuickAddWeight,
	})),
);

const AddPhotoDialog = lazy(() =>
	import("#/features/photos/components/AddPhotoDialog").then((module) => ({
		default: module.AddPhotoDialog,
	})),
);

type AddMenuProps = {
	enableShortcuts?: boolean;
};

type AddPhotoRequestListener = (trigger: HTMLElement | null) => void;

const photoRequestListeners = new Set<AddPhotoRequestListener>();

/**
 * Requests the single add-photo dialog owned by the mounted AddMenu. Dashboard
 * actions call this instead of mounting a second dialog instance.
 *
 * @param trigger - Element that opened the flow and should regain focus on close.
 */
export function openAddPhotoDialog(trigger?: HTMLElement | null) {
	for (const listener of [...photoRequestListeners]) {
		listener(trigger ?? null);
	}
}

/**
 * Captures whatever was focused before a keyboard shortcut or external action
 * opened a dialog, so focus can return there on close.
 */
function currentFocusReturnTarget(): HTMLElement | null {
	if (typeof document === "undefined") {
		return null;
	}
	const active = document.activeElement;
	return active instanceof HTMLElement && active !== document.body
		? active
		: null;
}

/**
 * Single add action that opens either the weight or the photo flow. Both the
 * desktop header trigger and the mobile FAB always render and switch via CSS,
 * so SSR and hydration never disagree; they share state, dialogs, and the
 * "W"/"P" shortcuts. The shortcuts are ignored while typing, while a menu has
 * focus, with modifier keys, or while a dialog is open.
 *
 * @param props.enableShortcuts - Whether global keyboard shortcuts are active.
 * @returns Both add triggers and the shared controlled dialogs.
 */
export function AddMenu({ enableShortcuts = true }: AddMenuProps) {
	const [weightOpen, setWeightOpen] = useState(false);
	const [photoOpen, setPhotoOpen] = useState(false);
	const lastTriggerRef = useRef<HTMLElement | null>(null);
	const hadOpenDialogRef = useRef(false);

	const rememberTrigger = (element: HTMLElement | null) => {
		lastTriggerRef.current = element;
	};

	useEffect(() => {
		const listener: AddPhotoRequestListener = (trigger) => {
			lastTriggerRef.current = trigger ?? currentFocusReturnTarget();
			setPhotoOpen(true);
		};
		photoRequestListeners.add(listener);
		return () => {
			photoRequestListeners.delete(listener);
		};
	}, []);

	const dialogOpen = weightOpen || photoOpen;

	// Controlled dialogs have no DialogTrigger of their own, so Radix cannot
	// restore focus to the real trigger; put it back on the element that opened
	// the flow once the dialog closes.
	useEffect(() => {
		if (dialogOpen) {
			hadOpenDialogRef.current = true;
			return;
		}
		if (!hadOpenDialogRef.current) {
			return;
		}
		hadOpenDialogRef.current = false;
		const trigger = lastTriggerRef.current;
		if (trigger?.isConnected) {
			trigger.focus();
		}
	}, [dialogOpen]);

	useEffect(() => {
		if (!enableShortcuts) {
			return;
		}

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
				return;
			}

			// Keys pressed inside an open menu belong to menu navigation, not to
			// the global add shortcuts.
			const target = event.target instanceof HTMLElement ? event.target : null;
			if (target?.closest('[role="menu"]')) {
				return;
			}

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
			if (key === "w" || key === "p") {
				event.preventDefault();
				lastTriggerRef.current = currentFocusReturnTarget();
				if (key === "w") {
					setWeightOpen(true);
				} else {
					setPhotoOpen(true);
				}
			}
		};

		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [enableShortcuts]);

	const renderMenuItems = () => (
		<>
			<DropdownMenuItem onSelect={() => setWeightOpen(true)}>
				<Scale className="size-4" aria-hidden="true" />
				{m.add_weight()}
				<DropdownMenuShortcut className="hidden sm:inline-flex">
					W
				</DropdownMenuShortcut>
			</DropdownMenuItem>
			<DropdownMenuItem onSelect={() => setPhotoOpen(true)}>
				<ImagePlus className="size-4" aria-hidden="true" />
				{m.add_photo()}
				<DropdownMenuShortcut className="hidden sm:inline-flex">
					P
				</DropdownMenuShortcut>
			</DropdownMenuItem>
		</>
	);

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						type="button"
						size="sm"
						className="hidden sm:inline-flex"
						aria-keyshortcuts={enableShortcuts ? "W P" : undefined}
						onPointerDown={(event) => rememberTrigger(event.currentTarget)}
						onKeyDown={(event) => rememberTrigger(event.currentTarget)}
					>
						<Plus className="size-4" aria-hidden="true" />
						{m.add()}
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="w-48">
					{renderMenuItems()}
				</DropdownMenuContent>
			</DropdownMenu>

			{/* Two menu roots keep each trigger's popover anchored to that trigger;
			    only one trigger is visible per breakpoint, while state/dialogs stay shared. */}
			<div
				className={cn(
					MOBILE_TAB_BAR_CONTENT_CLASS,
					"pointer-events-none fixed inset-x-0 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-50 flex justify-center sm:hidden",
				)}
			>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<button
							type="button"
							aria-label={m.add()}
							onPointerDown={(event) => rememberTrigger(event.currentTarget)}
							onKeyDown={(event) => rememberTrigger(event.currentTarget)}
							className="pointer-events-auto flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						>
							<Plus className="size-6" aria-hidden="true" />
						</button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="center" className="w-48">
						{renderMenuItems()}
					</DropdownMenuContent>
				</DropdownMenu>
			</div>

			{weightOpen ? (
				<Suspense fallback={null}>
					<QuickAddWeight open onOpenChange={setWeightOpen} />
				</Suspense>
			) : null}
			{photoOpen ? (
				<Suspense fallback={null}>
					<AddPhotoDialog open onOpenChange={setPhotoOpen} />
				</Suspense>
			) : null}
		</>
	);
}

import { useCallback, useEffect, useRef } from "react";

type FocusableElement = HTMLElement | SVGElement;

const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"]';
const FOCUSABLE_SELECTOR =
	'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [role="button"], [role="radio"], [role="menuitem"], [role="switch"], [role="tab"]';

function isFocusableElement(
	target: EventTarget | null,
): target is FocusableElement {
	return target instanceof HTMLElement || target instanceof SVGElement;
}

export type FocusReturn = {
	/** Remembers an explicit trigger for flows that open from inside another dialog. */
	remember: (element: FocusableElement | null) => void;
	/** Pass to the dialog content's `onCloseAutoFocus` prop. */
	onCloseAutoFocus: (event: Event) => void;
};

/**
 * Returns focus to whichever element was focused or pressed before a controlled
 * dialog opened. Radix only restores focus to a `DialogTrigger`, so dialogs
 * opened from charts, menus, or shared state lose focus unless they restore it
 * explicitly.
 *
 * @param open - Whether the dialog is currently open.
 * @param fallback - Optional focus target when the original trigger was removed.
 * @returns Handlers to remember a trigger and restore focus on close.
 */
export function useFocusReturn(
	open: boolean,
	fallback?: () => FocusableElement | null,
): FocusReturn {
	const triggerRef = useRef<FocusableElement | null>(null);

	useEffect(() => {
		if (open) {
			return;
		}
		const active = document.activeElement;
		if (
			active !== document.body &&
			isFocusableElement(active) &&
			!active.closest(DIALOG_SELECTOR)
		) {
			triggerRef.current = active;
		}
		const onFocusIn = (event: FocusEvent) => {
			const target = event.target;
			if (!isFocusableElement(target)) return;
			// Focus moving inside another dialog is not a page trigger.
			if (target.closest(DIALOG_SELECTOR)) return;
			triggerRef.current = target;
		};
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target;
			if (!(target instanceof Element)) return;
			if (target.closest(DIALOG_SELECTOR)) return;
			const focusable = target.closest(FOCUSABLE_SELECTOR);
			if (isFocusableElement(focusable)) {
				triggerRef.current = focusable;
			}
		};
		document.addEventListener("focusin", onFocusIn, true);
		document.addEventListener("pointerdown", onPointerDown, true);
		return () => {
			document.removeEventListener("focusin", onFocusIn, true);
			document.removeEventListener("pointerdown", onPointerDown, true);
		};
	}, [open]);

	const remember = useCallback((element: FocusableElement | null) => {
		triggerRef.current = element;
	}, []);

	const onCloseAutoFocus = useCallback(
		(event: Event) => {
			// Always prevent Radix's default, which tries to focus a non-existent trigger.
			event.preventDefault();
			const trigger = triggerRef.current;
			if (trigger?.isConnected) {
				trigger.focus();
				return;
			}
			fallback?.()?.focus();
		},
		[fallback],
	);

	return { remember, onCloseAutoFocus };
}

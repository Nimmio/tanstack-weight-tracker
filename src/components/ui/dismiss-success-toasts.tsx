import { useEffect } from "react";
import { toast } from "sonner";

/**
 * Closes plain success toasts when it mounts. Dialogs render it inside their
 * content, which only mounts on opening, so an old confirmation does not cover
 * the dialog. Toasts with an action, errors, and loading toasts stay.
 *
 * @returns Nothing.
 */
export function DismissSuccessToasts() {
	useEffect(() => {
		for (const item of toast.getToasts()) {
			if ("type" in item && item.type === "success" && !item.action) {
				toast.dismiss(item.id);
			}
		}
	}, []);

	return null;
}

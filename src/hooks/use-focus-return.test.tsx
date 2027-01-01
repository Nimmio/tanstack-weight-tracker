import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useFocusReturn } from "./use-focus-return";

function closeEvent() {
	return { preventDefault: vi.fn() } as unknown as Event;
}

describe("useFocusReturn", () => {
	afterEach(() => {
		document.body.innerHTML = "";
	});

	it("restores focus to the element focused before opening", () => {
		const trigger = document.createElement("button");
		document.body.append(trigger);
		trigger.focus();

		const { result, rerender } = renderHook(
			({ open }: { open: boolean }) => useFocusReturn(open),
			{ initialProps: { open: false } },
		);

		rerender({ open: true });
		trigger.blur();
		// A control inside the dialog receiving focus must not replace the trigger.
		const inside = document.createElement("button");
		const dialog = document.createElement("div");
		dialog.setAttribute("role", "dialog");
		dialog.append(inside);
		document.body.append(dialog);
		inside.focus();

		rerender({ open: false });
		const event = closeEvent();
		act(() => result.current.onCloseAutoFocus(event));

		expect(event.preventDefault).toHaveBeenCalled();
		expect(document.activeElement).toBe(trigger);
	});

	it("remembers a pointer target even when it did not take focus", () => {
		const trigger = document.createElement("button");
		document.body.append(trigger);

		const { result, rerender } = renderHook(
			({ open }: { open: boolean }) => useFocusReturn(open),
			{ initialProps: { open: false } },
		);

		act(() => {
			trigger.dispatchEvent(
				new Event("pointerdown", { bubbles: true, cancelable: true }),
			);
		});
		rerender({ open: true });
		rerender({ open: false });
		act(() => result.current.onCloseAutoFocus(closeEvent()));

		expect(document.activeElement).toBe(trigger);
	});

	it("uses the fallback when the trigger was removed", () => {
		const trigger = document.createElement("button");
		const fallback = document.createElement("div");
		fallback.tabIndex = -1;
		document.body.append(trigger, fallback);
		trigger.focus();

		const { result, rerender } = renderHook(
			({ open }: { open: boolean }) => useFocusReturn(open, () => fallback),
			{ initialProps: { open: false } },
		);

		rerender({ open: true });
		trigger.remove();
		rerender({ open: false });
		act(() => result.current.onCloseAutoFocus(closeEvent()));

		expect(document.activeElement).toBe(fallback);
	});

	it("lets an explicit remember override the tracked element", () => {
		const outside = document.createElement("button");
		const nested = document.createElement("button");
		const dialog = document.createElement("div");
		dialog.setAttribute("role", "dialog");
		dialog.append(nested);
		document.body.append(outside, dialog);
		outside.focus();

		const { result, rerender } = renderHook(
			({ open }: { open: boolean }) => useFocusReturn(open),
			{ initialProps: { open: false } },
		);

		nested.focus();
		act(() => result.current.remember(nested));
		rerender({ open: true });
		rerender({ open: false });
		act(() => result.current.onCloseAutoFocus(closeEvent()));

		expect(document.activeElement).toBe(nested);
	});
});

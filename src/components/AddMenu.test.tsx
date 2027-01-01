import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AddMenu, openAddPhotoDialog } from "./AddMenu";

vi.mock("#/features/weights/components/QuickAddWeight", () => ({
	QuickAddWeight: ({
		open,
		onOpenChange,
	}: {
		open: boolean;
		onOpenChange: (open: boolean) => void;
	}) =>
		open ? (
			<div role="dialog">
				Add weight dialog
				<button type="button" onClick={() => onOpenChange(false)}>
					Close weight dialog
				</button>
			</div>
		) : null,
}));

vi.mock("#/features/photos/components/AddPhotoDialog", () => ({
	AddPhotoDialog: ({
		open,
		onOpenChange,
	}: {
		open: boolean;
		onOpenChange: (open: boolean) => void;
	}) =>
		open ? (
			<div role="dialog">
				Add photo dialog
				<button type="button" onClick={() => onOpenChange(false)}>
					Close photo dialog
				</button>
			</div>
		) : null,
}));

function getTriggers() {
	const buttons = screen.getAllByRole("button", { name: "Add" });
	const header = buttons.find((button) =>
		button.hasAttribute("aria-keyshortcuts"),
	);
	const fab = buttons.find(
		(button) => !button.hasAttribute("aria-keyshortcuts"),
	);
	if (!header || !fab) {
		throw new Error("Expected both header and FAB triggers");
	}
	return { header, fab };
}

describe("AddMenu", () => {
	it("renders both triggers for CSS-based switching and exposes shortcuts once", async () => {
		const user = userEvent.setup();
		render(<AddMenu />);

		const { header, fab } = getTriggers();
		expect(header).toHaveAttribute("aria-keyshortcuts", "W P");
		expect(header).toHaveClass("hidden", "sm:inline-flex");
		expect(fab).not.toHaveAttribute("aria-keyshortcuts");
		expect(fab.parentElement).toHaveClass("sm:hidden");

		await user.click(header);
		expect(
			screen.getByRole("menuitem", { name: /Add weight/ }),
		).not.toHaveAttribute("aria-keyshortcuts");
		expect(
			screen.getByRole("menuitem", { name: /Add photo/ }),
		).not.toHaveAttribute("aria-keyshortcuts");
		expect(screen.getByText("W")).toHaveClass("hidden", "sm:inline-flex");
		expect(screen.getByText("P")).toHaveClass("hidden", "sm:inline-flex");
	});

	it("opens the weight dialog from the menu", async () => {
		const user = userEvent.setup();
		render(<AddMenu />);
		const { header } = getTriggers();

		await user.click(header);
		await user.click(screen.getByRole("menuitem", { name: /Add weight/ }));

		expect(await screen.findByText("Add weight dialog")).toBeInTheDocument();
	});

	it("opens both dialogs with the W and P shortcuts", async () => {
		const first = render(<AddMenu />);
		fireEvent.keyDown(window, { key: "w" });
		expect(await screen.findByText("Add weight dialog")).toBeInTheDocument();
		first.unmount();

		render(<AddMenu />);
		fireEvent.keyDown(window, { key: "p" });
		expect(await screen.findByText("Add photo dialog")).toBeInTheDocument();
	});

	it("ignores shortcuts while typing, with modifiers, or inside a menu", () => {
		render(<AddMenu />);
		const input = document.createElement("input");
		document.body.appendChild(input);

		fireEvent.keyDown(input, { key: "w" });
		fireEvent.keyDown(window, { key: "w", shiftKey: true });
		fireEvent.keyDown(window, { key: "p", altKey: true });
		fireEvent.keyDown(window, { key: "w", ctrlKey: true });
		fireEvent.keyDown(window, { key: "p", metaKey: true });

		const menu = document.createElement("div");
		menu.setAttribute("role", "menu");
		const item = document.createElement("div");
		item.setAttribute("role", "menuitem");
		menu.appendChild(item);
		document.body.appendChild(menu);
		fireEvent.keyDown(item, { key: "w", bubbles: true });

		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("returns focus to the triggering button after the dialog closes", async () => {
		const user = userEvent.setup();
		render(<AddMenu />);
		const { header } = getTriggers();

		await user.click(header);
		await user.click(screen.getByRole("menuitem", { name: /Add weight/ }));
		expect(await screen.findByText("Add weight dialog")).toBeInTheDocument();

		await user.click(
			screen.getByRole("button", { name: "Close weight dialog" }),
		);

		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		await waitFor(() => expect(header).toHaveFocus());
	});

	it("opens the shared photo dialog and restores focus to an external trigger", async () => {
		const user = userEvent.setup();
		render(<AddMenu />);
		const externalTrigger = document.createElement("button");
		externalTrigger.type = "button";
		document.body.appendChild(externalTrigger);

		act(() => openAddPhotoDialog(externalTrigger));

		expect(await screen.findByText("Add photo dialog")).toBeInTheDocument();
		await user.click(
			screen.getByRole("button", { name: "Close photo dialog" }),
		);
		await waitFor(() => expect(externalTrigger).toHaveFocus());
		externalTrigger.remove();
	});
});

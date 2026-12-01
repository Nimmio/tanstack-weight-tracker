import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AddMenu } from "./AddMenu";

vi.mock("#/features/weights/components/QuickAddWeight", () => ({
	QuickAddWeight: ({ open }: { open: boolean }) =>
		open ? <div role="dialog">Add weight dialog</div> : null,
}));

vi.mock("#/features/photos/components/AddPhotoDialog", () => ({
	AddPhotoDialog: ({ open }: { open: boolean }) =>
		open ? <div role="dialog">Add photo dialog</div> : null,
}));

describe("AddMenu", () => {
	it("offers both add actions", async () => {
		const user = userEvent.setup();
		render(<AddMenu />);

		await user.click(screen.getByRole("button", { name: "Add" }));

		expect(
			screen.getByRole("menuitem", { name: /Add weight/ }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("menuitem", { name: /Add photo/ }),
		).toBeInTheDocument();
	});

	it("opens the weight dialog from the menu", async () => {
		const user = userEvent.setup();
		render(<AddMenu />);

		await user.click(screen.getByRole("button", { name: "Add" }));
		await user.click(screen.getByRole("menuitem", { name: /Add weight/ }));

		expect(await screen.findByText("Add weight dialog")).toBeInTheDocument();
	});

	it("opens both dialogs with the W and P shortcuts", () => {
		const first = render(<AddMenu />);
		fireEvent.keyDown(window, { key: "w" });
		expect(screen.getByText("Add weight dialog")).toBeInTheDocument();
		first.unmount();

		render(<AddMenu />);
		fireEvent.keyDown(window, { key: "p" });
		expect(screen.getByText("Add photo dialog")).toBeInTheDocument();
	});

	it("ignores shortcuts while typing", () => {
		render(<AddMenu />);
		const input = document.createElement("input");
		document.body.appendChild(input);

		fireEvent.keyDown(input, { key: "w" });

		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});
});

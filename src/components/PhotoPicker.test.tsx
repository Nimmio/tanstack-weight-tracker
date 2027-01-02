import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PhotoPicker } from "./PhotoPicker";

const files = [
	new File(["one"], "one.png", { type: "image/png" }),
	new File(["two"], "two.png", { type: "image/png" }),
];

describe("PhotoPicker", () => {
	it("shows details and a remove button in a row per photo", () => {
		const onChange = vi.fn();
		render(
			<PhotoPicker
				id="photos"
				files={files}
				onChange={onChange}
				multiple
				renderDetails={(file, index) => (
					<p>
						{index}: {file.name}
					</p>
				)}
			/>,
		);

		const rows = screen.getAllByRole("listitem");
		expect(rows).toHaveLength(2);
		expect(rows[1]).toHaveTextContent("1: two.png");
		fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[1]);
		expect(onChange).toHaveBeenCalledWith([files[0]]);
	});

	it("keeps the preview grid without details", () => {
		render(
			<PhotoPicker id="photos" files={files} onChange={vi.fn()} multiple />,
		);

		expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
		expect(screen.getAllByAltText("Selected photo preview")).toHaveLength(2);
	});

	it("locks removing while disabled", () => {
		render(
			<PhotoPicker id="photos" files={files} onChange={vi.fn()} disabled />,
		);

		for (const remove of screen.getAllByRole("button", { name: "Remove" })) {
			expect(remove).toBeDisabled();
		}
	});
});

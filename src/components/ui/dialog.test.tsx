import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./dialog";

describe("DialogContent", () => {
	const renderDialog = () =>
		render(
			<Dialog open>
				<DialogContent aria-describedby={undefined}>
					<DialogHeader>
						<DialogTitle>Title</DialogTitle>
					</DialogHeader>
				</DialogContent>
			</Dialog>,
		);

	it("offers a 40px close target", () => {
		renderDialog();

		expect(screen.getByRole("button", { name: "Close" })).toHaveClass(
			"top-2",
			"right-2",
			"size-10",
		);
	});

	it("keeps long titles clear of the close button on mobile", () => {
		renderDialog();

		expect(screen.getByText("Title").parentElement).toHaveClass("max-sm:px-6");
	});

	it("narrows its side padding on 320px screens", () => {
		renderDialog();

		expect(screen.getByRole("dialog")).toHaveClass("max-[359px]:px-4");
		expect(screen.getByText("Title").parentElement).toHaveClass(
			"max-[359px]:px-8!",
		);
	});
});

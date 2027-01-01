import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PhotoDayDialog } from "./PhotoDayDialog";

const photo = {
	id: "photo-1",
	s3Key: "users/user-a/photos/photo-1.jpg",
	takenOn: "2026-01-01",
	weightEntryId: null,
	angle: null,
	note: null,
	contentType: "image/jpeg",
	sizeBytes: 1000,
	createdAt: "2026-01-01T00:00:00.000Z",
	url: "https://signed.example/photo-1",
};

describe("PhotoDayDialog", () => {
	it("shows every photo for the selected day", () => {
		render(
			<PhotoDayDialog
				date="2026-01-01"
				photos={[photo, { ...photo, id: "photo-2" }]}
				onOpenChange={vi.fn()}
			/>,
		);

		expect(screen.getByRole("dialog")).toBeInTheDocument();
		expect(screen.getByText("2 photos on this day")).toBeInTheDocument();
		expect(
			screen.getAllByRole("img", {
				name: "Progress on January 1, 2026",
			}),
		).toHaveLength(2);
	});

	it("stays closed without a date", () => {
		render(<PhotoDayDialog date={null} photos={[]} onOpenChange={vi.fn()} />);

		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("decodes images asynchronously and reserves their aspect ratio", () => {
		render(
			<PhotoDayDialog
				date="2026-01-01"
				photos={[photo]}
				onOpenChange={vi.fn()}
			/>,
		);

		const image = screen.getByRole("img", {
			name: "Progress on January 1, 2026",
		});
		expect(image).toHaveAttribute("decoding", "async");
		expect(image).toHaveAttribute("width", "300");
		expect(image).toHaveAttribute("height", "400");
	});

	it("returns focus to the chart trigger after closing", async () => {
		const trigger = document.createElement("button");
		document.body.append(trigger);
		const { rerender } = render(
			<PhotoDayDialog date={null} photos={[]} onOpenChange={vi.fn()} />,
		);
		trigger.focus();

		rerender(
			<PhotoDayDialog
				date="2026-01-01"
				photos={[photo]}
				onOpenChange={vi.fn()}
			/>,
		);
		expect(screen.getByRole("dialog")).toBeInTheDocument();

		rerender(<PhotoDayDialog date={null} photos={[]} onOpenChange={vi.fn()} />);

		await waitFor(() => expect(trigger).toHaveFocus());
		trigger.remove();
	});
});

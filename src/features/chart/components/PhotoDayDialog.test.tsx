import { render, screen } from "@testing-library/react";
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
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { todayIso } from "#/lib/dates";
import { AddPhotoDialog } from "./AddPhotoDialog";

vi.mock("./PhotoUploader", () => ({
	PhotoUploader: ({
		takenOn,
		onUploaded,
	}: {
		takenOn: string;
		onUploaded?: (photo: { id: string }) => void;
	}) => (
		<button type="button" onClick={() => onUploaded?.({ id: "photo-1" })}>
			Mock uploader {takenOn}
		</button>
	),
}));

describe("AddPhotoDialog", () => {
	it("opens on today's date", async () => {
		render(<AddPhotoDialog open onOpenChange={() => undefined} />);

		expect(
			await screen.findByRole("button", {
				name: `Mock uploader ${todayIso()}`,
			}),
		).toBeInTheDocument();
	});

	it("asks to close after a successful upload", async () => {
		const onOpenChange = vi.fn();
		render(<AddPhotoDialog open onOpenChange={onOpenChange} />);

		fireEvent.click(
			screen.getByRole("button", { name: `Mock uploader ${todayIso()}` }),
		);

		expect(onOpenChange).toHaveBeenCalledWith(false);
	});
});

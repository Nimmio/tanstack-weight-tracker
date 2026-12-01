import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
		render(<AddPhotoDialog />);

		fireEvent.click(screen.getByRole("button", { name: "Add photo" }));

		expect(
			await screen.findByRole("button", {
				name: `Mock uploader ${todayIso()}`,
			}),
		).toBeInTheDocument();
	});

	it("closes after a successful upload", async () => {
		render(<AddPhotoDialog />);

		fireEvent.click(screen.getByRole("button", { name: "Add photo" }));
		expect(await screen.findByRole("dialog")).toBeInTheDocument();

		// The real uploader calls onUploaded; this mock proves the dialog wiring
		// by invoking the same callback through the uploader prop.
		fireEvent.click(
			screen.getByRole("button", { name: `Mock uploader ${todayIso()}` }),
		);

		await waitFor(() =>
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
		);
	});
});

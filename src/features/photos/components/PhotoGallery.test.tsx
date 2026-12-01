import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PhotoGallery } from "./PhotoGallery";

const mocks = vi.hoisted(() => ({
	update: vi.fn(),
	remove: vi.fn(),
}));

const photos = [
	{
		id: "photo-1",
		s3Key: "users/user-a/photos/photo-1.jpg",
		takenOn: "2026-01-01",
		weightEntryId: null,
		contentType: "image/jpeg",
		sizeBytes: 1000,
		createdAt: "2026-01-01T00:00:00.000Z",
		url: "https://signed.example/photo-1",
	},
];

vi.mock("../queries", () => ({
	usePhotos: () => ({ data: photos, isLoading: false }),
	useUpdatePhotoDate: () => ({
		mutateAsync: mocks.update,
		isPending: false,
	}),
	useRemovePhoto: () => ({ mutateAsync: mocks.remove, isPending: false }),
}));

vi.mock("./AddPhotoButton", () => ({
	AddPhotoButton: () => <button type="button">Add photo</button>,
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));

describe("PhotoGallery", () => {
	it("renders lazy-loaded photos", () => {
		render(<PhotoGallery />);

		const image = screen.getByRole("img", {
			name: "Progress on January 1, 2026",
		});
		expect(image).toHaveAttribute("loading", "lazy");
		expect(image).toHaveAttribute("src", "https://signed.example/photo-1");
	});

	it("opens the lightbox and updates the date", async () => {
		mocks.update.mockResolvedValue({});
		render(<PhotoGallery />);

		fireEvent.click(
			screen.getByRole("button", { name: /Progress on January 1, 2026/ }),
		);
		fireEvent.click(await screen.findByRole("button", { name: "Change date" }));
		fireEvent.change(screen.getByLabelText("New date"), {
			target: { value: "2026-01-03" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save date" }));

		await waitFor(() => {
			expect(mocks.update).toHaveBeenCalledWith({
				id: "photo-1",
				takenOn: "2026-01-03",
			});
		});
	});

	it("confirms before deleting", async () => {
		mocks.remove.mockResolvedValue({ removed: true });
		render(<PhotoGallery />);

		fireEvent.click(
			screen.getByRole("button", { name: /Progress on January 1, 2026/ }),
		);
		fireEvent.click(
			await screen.findByRole("button", { name: "Delete photo" }),
		);
		expect(await screen.findByText("Delete this photo?")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));

		await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith("photo-1"));
	});
});

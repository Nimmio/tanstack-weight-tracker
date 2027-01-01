import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoLightbox } from "./PhotoLightbox";

type TestPhoto = {
	id: string;
	s3Key: string;
	takenOn: string;
	weightEntryId: string | null;
	angle: "FRONT" | "SIDE" | "BACK" | null;
	note: string | null;
	contentType: string;
	sizeBytes: number;
	createdAt: string;
	url: string;
};

const mocks = vi.hoisted(() => ({
	update: vi.fn(),
	remove: vi.fn(),
}));

vi.mock("../queries", () => ({
	useUpdatePhotoDate: () => ({ mutateAsync: mocks.update, isPending: false }),
	useRemovePhoto: () => ({ mutateAsync: mocks.remove, isPending: false }),
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));

const photos: TestPhoto[] = [
	{
		id: "photo-1",
		s3Key: "users/user-a/photos/photo-1.jpg",
		takenOn: "2026-01-01",
		weightEntryId: null,
		angle: "FRONT",
		note: "Morning note",
		contentType: "image/jpeg",
		sizeBytes: 1000,
		createdAt: "2026-01-01T00:00:00.000Z",
		url: "https://signed.example/photo-1",
	},
	{
		id: "photo-2",
		s3Key: "users/user-a/photos/photo-2.jpg",
		takenOn: "2026-01-02",
		weightEntryId: null,
		angle: "SIDE",
		note: null,
		contentType: "image/jpeg",
		sizeBytes: 1000,
		createdAt: "2026-01-02T00:00:00.000Z",
		url: "https://signed.example/photo-2",
	},
];

describe("PhotoLightbox", () => {
	beforeEach(() => {
		mocks.update.mockReset();
		mocks.remove.mockReset();
	});

	it("announces the date and angle, shows the note, and scrolls on small viewports", async () => {
		render(
			<PhotoLightbox
				photos={photos}
				selectedId="photo-1"
				onSelectedIdChange={vi.fn()}
			/>,
		);

		const dialog = await screen.findByRole("dialog");
		expect(dialog).toHaveClass("max-h-[calc(100dvh-2rem)]");
		expect(dialog).toHaveClass("overflow-y-auto");
		expect(
			within(dialog).getByRole("img", {
				name: "Progress on January 1, 2026, Front",
			}),
		).toBeInTheDocument();
		expect(within(dialog).getByText("Morning note")).toBeInTheDocument();
	});

	it("limits the image height while editing and keeps input across refetches", async () => {
		const { rerender } = render(
			<PhotoLightbox
				photos={photos}
				selectedId="photo-1"
				onSelectedIdChange={vi.fn()}
			/>,
		);

		const dialog = await screen.findByRole("dialog");
		fireEvent.click(
			within(dialog).getByRole("button", { name: "Change date" }),
		);
		expect(
			within(dialog).getByRole("img", {
				name: "Progress on January 1, 2026, Front",
			}),
		).toHaveClass("max-h-[40vh]");

		fireEvent.change(within(dialog).getByLabelText("Note (optional)"), {
			target: { value: "New note" },
		});

		rerender(
			<PhotoLightbox
				photos={photos.map((photo) => ({
					...photo,
					url: `${photo.url}?fresh=1`,
				}))}
				selectedId="photo-1"
				onSelectedIdChange={vi.fn()}
			/>,
		);

		expect(screen.getByLabelText("Note (optional)")).toHaveValue("New note");
	});

	it("leaves edit mode when the selected photo changes", async () => {
		const { rerender } = render(
			<PhotoLightbox
				photos={photos}
				selectedId="photo-1"
				onSelectedIdChange={vi.fn()}
			/>,
		);

		const dialog = await screen.findByRole("dialog");
		fireEvent.click(
			within(dialog).getByRole("button", { name: "Change date" }),
		);
		expect(screen.getByLabelText("Note (optional)")).toBeInTheDocument();

		rerender(
			<PhotoLightbox
				photos={photos}
				selectedId="photo-2"
				onSelectedIdChange={vi.fn()}
			/>,
		);

		expect(screen.queryByLabelText("Note (optional)")).not.toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Change date" }),
		).toBeInTheDocument();
	});
});

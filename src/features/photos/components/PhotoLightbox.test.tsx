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
	photo: vi.fn(),
	refetchPhoto: vi.fn(),
}));

vi.mock("../queries", () => ({
	usePhoto: mocks.photo,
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
		mocks.refetchPhoto.mockReset().mockResolvedValue(undefined);
		mocks.photo.mockReset().mockImplementation((id: string | null) => ({
			data: id ? { url: `https://signed.example/${id}-renewed` } : undefined,
			refetch: mocks.refetchPhoto,
		}));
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

	it("renews only the selected photo when its full-size URL has expired", async () => {
		render(
			<PhotoLightbox
				photos={photos}
				selectedId="photo-1"
				onSelectedIdChange={vi.fn()}
			/>,
		);

		const image = within(await screen.findByRole("dialog")).getByRole("img");
		expect(image).toHaveAttribute("src", "https://signed.example/photo-1");
		expect(mocks.photo).toHaveBeenLastCalledWith(null);

		fireEvent.error(image);
		expect(mocks.photo).toHaveBeenLastCalledWith("photo-1");
		expect(image).toHaveAttribute(
			"src",
			"https://signed.example/photo-1-renewed",
		);

		// The renewed URL can expire too; a broken image must not loop.
		fireEvent.error(image);
		fireEvent.error(image);
		expect(mocks.refetchPhoto).toHaveBeenCalledOnce();
	});

	it("shows a selected photo outside the loaded pages without a position", async () => {
		render(
			<PhotoLightbox
				photos={[photos[1]]}
				detachedPhoto={photos[0]}
				hasMore
				selectedId="photo-1"
				onSelectedIdChange={vi.fn()}
			/>,
		);

		const dialog = await screen.findByRole("dialog");
		expect(within(dialog).getByText("Morning note")).toBeInTheDocument();
		expect(within(dialog).queryByText(/\/ 1/)).not.toBeInTheDocument();
		for (const name of ["Previous", "Next"]) {
			expect(within(dialog).getByRole("button", { name })).toHaveAttribute(
				"aria-disabled",
				"true",
			);
		}
	});

	it("does not move on to a late page once the user edits", async () => {
		const onSelectedIdChange = vi.fn();
		const props = {
			selectedId: "photo-1",
			onSelectedIdChange,
			hasMore: true,
			isLoadingMore: true,
			onLoadMore: vi.fn(),
		};
		const { rerender } = render(
			<PhotoLightbox {...props} photos={[photos[0]]} />,
		);
		fireEvent.click(await screen.findByRole("button", { name: "Next" }));
		fireEvent.click(screen.getByRole("button", { name: "Change date" }));
		rerender(
			<PhotoLightbox {...props} photos={photos} isLoadingMore={false} />,
		);

		expect(onSelectedIdChange).not.toHaveBeenCalled();
		expect(screen.getByLabelText("Note (optional)")).toBeInTheDocument();
	});
});

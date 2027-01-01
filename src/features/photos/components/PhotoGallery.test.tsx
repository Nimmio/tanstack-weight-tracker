import {
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoGallery } from "./PhotoGallery";

type TestPhoto = {
	id: string;
	s3Key: string;
	takenOn: string;
	weightEntryId: null;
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
	refetch: vi.fn(),
	query: {
		isError: false,
	},
	/** Stable per photo array, like cached query data. */
	pages: new WeakMap<object, Map<string, unknown>>(),
	photos: [] as TestPhoto[],
}));

const photos: TestPhoto[] = [
	{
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
	},
	{
		id: "photo-2",
		s3Key: "users/user-a/photos/photo-2.jpg",
		takenOn: "2026-01-02",
		weightEntryId: null,
		angle: null,
		note: null,
		contentType: "image/jpeg",
		sizeBytes: 1000,
		createdAt: "2026-01-02T00:00:00.000Z",
		url: "https://signed.example/photo-2",
	},
];

vi.mock("../queries", () => ({
	usePhotosPage: ({ angle }: { angle?: string } = {}) => {
		const cache = mocks.pages.get(mocks.photos) ?? new Map();
		mocks.pages.set(mocks.photos, cache);
		const key = angle ?? "ALL";
		if (!cache.has(key)) {
			cache.set(key, {
				pages: [
					{
						items: mocks.photos.filter(
							(photo) => !angle || (photo.angle ?? "NONE") === angle,
						),
						nextCursor: null,
					},
				],
			});
		}
		return {
			data: mocks.query.isError ? undefined : cache.get(key),
			isPending: false,
			isFetching: false,
			isError: mocks.query.isError,
			isFetchNextPageError: false,
			hasNextPage: false,
			fetchNextPage: vi.fn(),
			refetch: mocks.refetch,
		};
	},
	usePhotoPickerOptions: () => ({ data: mocks.photos }),
	usePhoto: () => ({
		data: undefined,
		error: null,
		isFetching: false,
		refetch: vi.fn(),
	}),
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
	beforeEach(() => {
		mocks.update.mockReset();
		mocks.remove.mockReset();
		mocks.refetch.mockReset().mockResolvedValue(undefined);
		mocks.query.isError = false;
		mocks.photos = photos.map((photo) => ({ ...photo }));
	});

	it("shows a query error with retry instead of the empty state", () => {
		mocks.query.isError = true;
		render(<PhotoGallery />);

		expect(screen.getByText("Couldn't load your data.")).toBeInTheDocument();
		expect(screen.queryByText("No photos yet")).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		expect(mocks.refetch).toHaveBeenCalled();
	});

	it("renders lazy-loaded photos", () => {
		render(<PhotoGallery />);

		const image = screen.getByRole("img", {
			name: "Progress on January 1, 2026",
		});
		expect(image).toHaveAttribute("loading", "lazy");
		expect(image).toHaveAttribute("decoding", "async");
		expect(image).toHaveAttribute("src", "https://signed.example/photo-1");
		expect(screen.getByText("January 1, 2026")).not.toHaveClass("md:opacity-0");
	});

	it("announces the photo position and keeps focus on the arrow buttons", async () => {
		render(<PhotoGallery />);

		fireEvent.click(
			screen.getByRole("button", { name: /Progress on January 1, 2026/ }),
		);
		const dialog = await screen.findByRole("dialog");
		expect(within(dialog).getByText("Photo 1 of 2")).toBeInTheDocument();

		const next = within(dialog).getByRole("button", { name: "Next" });
		expect(next).toHaveAttribute("aria-disabled", "false");
		next.focus();
		fireEvent.click(next);

		expect(within(dialog).getByText("Photo 2 of 2")).toBeInTheDocument();
		expect(next).toHaveAttribute("aria-disabled", "true");
		expect(next).not.toBeDisabled();
		expect(next).toHaveFocus();

		// Clicking the disabled edge is a no-op instead of wrapping around.
		fireEvent.click(next);
		expect(within(dialog).getByText("Photo 2 of 2")).toBeInTheDocument();
	});

	it("returns focus to the photo trigger when the lightbox closes", async () => {
		render(<PhotoGallery />);
		const trigger = screen.getByRole("button", {
			name: /Progress on January 1, 2026/,
		});
		trigger.focus();
		fireEvent.click(trigger);
		const dialog = await screen.findByRole("dialog");

		fireEvent.keyDown(dialog, { key: "Escape" });

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});
		await waitFor(() => expect(trigger).toHaveFocus());
	});

	it("opens the lightbox and updates the date", async () => {
		mocks.update.mockResolvedValue({});
		render(<PhotoGallery />);

		fireEvent.click(
			screen.getByRole("button", { name: /Progress on January 1, 2026/ }),
		);
		fireEvent.click(await screen.findByRole("button", { name: "Change date" }));
		fireEvent.click(screen.getByLabelText("New date"));
		fireEvent.click(
			await screen.findByRole("button", { name: /January 3rd, 2026/ }),
		);
		expect(screen.getByLabelText("New date")).toHaveTextContent(
			"January 3, 2026",
		);
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.update).toHaveBeenCalledWith({
				id: "photo-1",
				takenOn: "2026-01-03",
				angle: null,
				note: null,
			});
		});
	});

	it("shows untagged old photos and filters by angle", () => {
		render(<PhotoGallery />);

		expect(screen.getAllByText("Untagged").length).toBeGreaterThan(0);
		fireEvent.click(screen.getByRole("radio", { name: "Front" }));
		expect(
			screen.getByText("No photos match this filter."),
		).toBeInTheDocument();
		fireEvent.click(screen.getByRole("radio", { name: "Untagged" }));
		expect(
			screen.getByRole("img", { name: "Progress on January 1, 2026" }),
		).toBeInTheDocument();
	});

	it("edits the angle and note in the lightbox", async () => {
		mocks.update.mockResolvedValue({});
		render(<PhotoGallery />);

		fireEvent.click(
			screen.getByRole("button", { name: /Progress on January 1, 2026/ }),
		);
		fireEvent.click(await screen.findByRole("button", { name: "Change date" }));
		fireEvent.click(screen.getByRole("radio", { name: "Front" }));
		fireEvent.change(screen.getByLabelText("Note (optional)"), {
			target: { value: "  Morning  " },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.update).toHaveBeenCalledWith({
				id: "photo-1",
				takenOn: "2026-01-01",
				angle: "FRONT",
				note: "Morning",
			});
		});
	});

	it("keeps edit input when the photos refetch with new signed URLs", async () => {
		const { rerender } = render(<PhotoGallery />);

		fireEvent.click(
			screen.getByRole("button", { name: /Progress on January 1, 2026/ }),
		);
		fireEvent.click(await screen.findByRole("button", { name: "Change date" }));
		fireEvent.click(screen.getByLabelText("New date"));
		fireEvent.click(
			await screen.findByRole("button", { name: /January 3rd, 2026/ }),
		);
		fireEvent.click(screen.getByRole("radio", { name: "Front" }));
		fireEvent.change(screen.getByLabelText("Note (optional)"), {
			target: { value: "  Morning  " },
		});

		mocks.photos = photos.map((photo) => ({
			...photo,
			url: `${photo.url}?fresh=1`,
		}));
		rerender(<PhotoGallery />);

		expect(screen.getByLabelText("New date")).toHaveTextContent(
			"January 3, 2026",
		);
		expect(screen.getByRole("radio", { name: "Front" })).toBeChecked();
		expect(screen.getByLabelText("Note (optional)")).toHaveValue("  Morning  ");
	});

	it("keeps the selected photo when the list reorders after a refetch", async () => {
		const { rerender } = render(<PhotoGallery />);

		fireEvent.click(
			screen.getByRole("button", { name: /Progress on January 1, 2026/ }),
		);
		expect(
			within(await screen.findByRole("dialog")).getByText("1 / 2"),
		).toBeInTheDocument();

		mocks.photos = [
			{ ...photos[1] },
			{ ...photos[0], url: "https://signed.example/photo-1-fresh" },
		];
		rerender(<PhotoGallery />);

		const dialog = screen.getByRole("dialog");
		expect(within(dialog).getByText("2 / 2")).toBeInTheDocument();
		expect(
			within(dialog).getByRole("img", {
				name: "Progress on January 1, 2026, Untagged",
			}),
		).toHaveAttribute("src", "https://signed.example/photo-1-fresh");
	});

	it("closes the lightbox when the selected photo leaves the angle filter", async () => {
		mocks.photos = [
			{ ...photos[0], angle: "FRONT" },
			{ ...photos[1], angle: "SIDE" },
		];
		const { rerender } = render(<PhotoGallery />);

		fireEvent.click(screen.getByRole("radio", { name: "Front" }));
		fireEvent.click(
			await screen.findByRole("button", {
				name: /Progress on January 1, 2026/,
			}),
		);
		expect(await screen.findByRole("dialog")).toBeInTheDocument();

		mocks.photos = [
			{ ...photos[0], angle: "SIDE" },
			{ ...photos[1], angle: "SIDE" },
		];
		rerender(<PhotoGallery />);

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});
	});

	it("does not navigate photos while editing the date", async () => {
		render(<PhotoGallery />);

		fireEvent.click(
			screen.getByRole("button", { name: /Progress on January 1, 2026/ }),
		);
		const dialog = await screen.findByRole("dialog");
		expect(within(dialog).getByText("1 / 2")).toBeInTheDocument();

		fireEvent.click(
			within(dialog).getByRole("button", { name: "Change date" }),
		);
		fireEvent.click(within(dialog).getByLabelText("New date"));
		const dayButton = await screen.findByRole("button", {
			name: /January 1st, 2026/,
		});
		fireEvent.keyDown(dayButton, { key: "ArrowRight" });
		expect(within(dialog).getByText("1 / 2")).toBeInTheDocument();

		fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
		fireEvent.keyDown(dialog, { key: "ArrowRight" });
		expect(within(dialog).getByText("2 / 2")).toBeInTheDocument();
	});

	it("closes the lightbox with Escape", async () => {
		render(<PhotoGallery />);

		fireEvent.click(
			screen.getByRole("button", { name: /Progress on January 1, 2026/ }),
		);
		const dialog = await screen.findByRole("dialog");
		fireEvent.keyDown(dialog, { key: "Escape" });

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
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

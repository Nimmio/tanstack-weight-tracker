import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "#/lib/errors";
import type { PhotoWithUrl } from "../server/photos.service";
import { PhotoGallery } from "./PhotoGallery";

const PAGE_SIZE = 4;

/** In-memory server with the same paging contract as the real one. */
const server = vi.hoisted(() => ({
	photos: [] as Array<Record<string, unknown>>,
	failCursor: null as string | null,
	listPhotosPage: vi.fn(),
	getPhoto: vi.fn(),
}));

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => ({ data: { user: { id: "user-a" } }, isPending: false }),
	},
}));

vi.mock("../server/photos", () => ({
	listPhotosPage: server.listPhotosPage,
	getPhoto: server.getPhoto,
	listPhotoPickerOptions: async () => server.photos,
	removePhoto: async ({ data }: { data: { id: string } }) => {
		server.photos = server.photos.filter((photo) => photo.id !== data.id);
		return { removed: true };
	},
	updatePhotoDate: async ({ data }: { data: { id: string } }) => {
		server.photos = server.photos
			.map((photo) => (photo.id === data.id ? { ...photo, ...data } : photo))
			.sort((a, b) => String(b.takenOn).localeCompare(String(a.takenOn)));
		return {};
	},
}));

vi.mock("./AddPhotoButton", () => ({
	AddPhotoButton: () => <button type="button">Add photo</button>,
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));

/** Creates `count` photos, newest first, one per day back from January 31. */
function createPhotos(count: number, angle: PhotoWithUrl["angle"] = null) {
	return Array.from({ length: count }, (_, index) => {
		const day = String(31 - index).padStart(2, "0");
		return {
			id: `photo-${index + 1}`,
			takenOn: `2026-01-${day}`,
			angle,
			note: null,
			weightEntryId: null,
			url: `https://signed.example/photo-${index + 1}`,
			thumbUrl: `https://signed.example/photo-${index + 1}-thumb`,
		};
	});
}

/** Renders the gallery with a real query client. */
function renderGallery() {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	render(
		<QueryClientProvider client={queryClient}>
			<PhotoGallery />
		</QueryClientProvider>,
	);
	return queryClient;
}

/** Finds all grid buttons. */
const thumbs = () =>
	screen.queryAllByRole("button", { name: /Progress on/, hidden: true });

describe("PhotoGallery pagination", () => {
	const originalObserver = globalThis.IntersectionObserver;

	beforeEach(() => {
		server.photos = createPhotos(6);
		server.failCursor = null;
		server.listPhotosPage
			.mockReset()
			.mockImplementation(
				async ({ data }: { data: { cursor?: string; angle?: string } }) => {
					if (data.cursor && data.cursor === server.failCursor) {
						throw new Error("offline");
					}
					const matching = server.photos.filter(
						(photo) => !data.angle || (photo.angle ?? "NONE") === data.angle,
					);
					const start = Number(data.cursor ?? 0);
					const end = start + PAGE_SIZE;
					return {
						items: matching.slice(start, end),
						nextCursor: end < matching.length ? String(end) : null,
					};
				},
			);
		server.getPhoto
			.mockReset()
			.mockImplementation(async ({ data }: { data: { id: string } }) => {
				const photo = server.photos.find(({ id }) => id === data.id);
				if (!photo) throw new AppError("Not found", "NOT_FOUND");
				return photo;
			});
	});

	afterEach(() => {
		vi.stubGlobal("IntersectionObserver", originalObserver);
	});

	it("loads the next page and never claims a partial month total", async () => {
		renderGallery();

		const heading = await screen.findByRole("heading", { level: 2 });
		expect(heading).toHaveTextContent("4 photos loaded");
		expect(screen.getAllByRole("img")[0]).toHaveAttribute(
			"src",
			"https://signed.example/photo-1-thumb",
		);

		fireEvent.click(screen.getByRole("button", { name: "Load more" }));
		await waitFor(() => expect(thumbs()).toHaveLength(6));
		expect(heading).toHaveTextContent(/· 6 photos$/);
		expect(
			screen.queryByRole("button", { name: "Load more" }),
		).not.toBeInTheDocument();
	});

	it("filters on the server and keeps the focused filter mounted", async () => {
		server.photos = [
			...createPhotos(2, "FRONT"),
			{ ...createPhotos(3)[2], angle: "SIDE" },
		];
		renderGallery();
		await waitFor(() => expect(thumbs()).toHaveLength(3));

		const side = screen.getByRole("radio", { name: "Side" });
		side.focus();
		fireEvent.click(side);
		// The new filter is still loading.
		expect(thumbs()).toHaveLength(0);
		expect(side).toHaveFocus();

		await waitFor(() => expect(thumbs()).toHaveLength(1));
		expect(server.listPhotosPage).toHaveBeenLastCalledWith({
			data: { cursor: undefined, angle: "SIDE" },
		});
		expect(screen.getByRole("radio", { name: "Side" })).toBe(side);
		expect(side).toHaveFocus();
	});

	it("shows a next-page error inline and does not retry by itself", async () => {
		vi.stubGlobal(
			"IntersectionObserver",
			class {
				constructor(private callback: IntersectionObserverCallback) {}
				observe() {
					this.callback(
						[{ isIntersecting: true } as IntersectionObserverEntry],
						this as unknown as IntersectionObserver,
					);
				}
				disconnect() {}
			},
		);
		server.failCursor = "4";
		renderGallery();

		const retry = await screen.findByRole("button", { name: "Retry" });
		expect(screen.getByRole("alert")).toBeInTheDocument();
		expect(thumbs()).toHaveLength(4);
		await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
		expect(server.listPhotosPage).toHaveBeenCalledTimes(2);

		server.failCursor = null;
		fireEvent.click(retry);
		await waitFor(() => expect(thumbs()).toHaveLength(6));
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});

	it("loads the next page from the lightbox with an honest counter", async () => {
		// Hold back page two to observe the waiting state.
		let release: () => void = () => {};
		const respond = server.listPhotosPage.getMockImplementation();
		server.listPhotosPage.mockImplementation(async (input) => {
			if (input.data.cursor) {
				await new Promise<void>((resolve) => {
					release = resolve;
				});
			}
			return respond?.(input);
		});
		renderGallery();
		await waitFor(() => expect(thumbs()).toHaveLength(4));

		fireEvent.click(thumbs()[3]);
		const dialog = await screen.findByRole("dialog");
		expect(within(dialog).getByText("4 / 4+")).toBeInTheDocument();
		expect(within(dialog).getByRole("img")).toHaveAttribute(
			"src",
			"https://signed.example/photo-4",
		);
		const next = within(dialog).getByRole("button", { name: "Next" });
		expect(next).toHaveAttribute("aria-disabled", "false");
		await waitFor(() => expect(server.listPhotosPage).toHaveBeenCalledTimes(2));
		fireEvent.click(next);
		expect(within(dialog).getByText("4 / 4+")).toBeInTheDocument();

		await act(async () => release());
		expect(await within(dialog).findByText("5 / 6")).toBeInTheDocument();
		expect(server.listPhotosPage).toHaveBeenCalledTimes(2);
	});

	it("offers a retry in the lightbox when the next page fails", async () => {
		server.failCursor = "4";
		renderGallery();
		await waitFor(() => expect(thumbs()).toHaveLength(4));
		fireEvent.click(thumbs()[3]);

		const dialog = await screen.findByRole("dialog");
		const retry = await within(dialog).findByRole("button", { name: "Retry" });
		server.failCursor = null;
		fireEvent.click(retry);
		expect(await within(dialog).findByText("5 / 6")).toBeInTheDocument();
	});

	it("keeps an edited photo open when it moves behind the loaded pages", async () => {
		server.photos = createPhotos(12);
		const queryClient = renderGallery();
		await waitFor(() => expect(thumbs()).toHaveLength(4));
		fireEvent.click(thumbs()[0]);
		const dialog = await screen.findByRole("dialog");
		fireEvent.click(
			within(dialog).getByRole("button", { name: "Change date" }),
		);
		fireEvent.change(screen.getByLabelText("Note (optional)"), {
			target: { value: "Draft" },
		});

		// Another device moved the photo to the end of the list.
		const [first, ...rest] = server.photos;
		server.photos = [...rest, { ...first, takenOn: "2025-01-01" }];
		await act(() => queryClient.invalidateQueries());

		expect(
			await within(dialog).findByText("January 1, 2025"),
		).toBeInTheDocument();
		expect(screen.getByLabelText("Note (optional)")).toHaveValue("Draft");
	});

	it("deletes in the lightbox and returns focus to the gallery", async () => {
		renderGallery();
		await waitFor(() => expect(thumbs()).toHaveLength(4));
		fireEvent.click(thumbs()[0]);
		fireEvent.click(
			await screen.findByRole("button", { name: "Delete photo" }),
		);
		fireEvent.click(await screen.findByRole("button", { name: "Delete" }));

		await waitFor(() =>
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
		);
		expect(
			screen.queryByRole("button", { name: "Progress on January 31, 2026" }),
		).not.toBeInTheDocument();
		await waitFor(() => expect(thumbs()).toHaveLength(4));
		await waitFor(() =>
			expect(document.activeElement).toHaveAttribute("data-photo-thumb"),
		);
		expect(server.getPhoto).not.toHaveBeenCalled();
	});

	it.each([
		{ others: 1, text: "No photos match this filter.", hasFilter: true },
		{ others: 0, text: "No photos yet", hasFilter: false },
	])(
		"shows '$text' after deleting the last match with $others other photos",
		async ({ others, text, hasFilter }) => {
			server.photos = [
				...createPhotos(1, "FRONT"),
				...createPhotos(2, "SIDE").slice(1, 1 + others),
			];
			renderGallery();
			fireEvent.click(await screen.findByRole("radio", { name: "Front" }));
			await waitFor(() => expect(thumbs()).toHaveLength(1));
			fireEvent.click(thumbs()[0]);
			fireEvent.click(
				await screen.findByRole("button", { name: "Delete photo" }),
			);
			fireEvent.click(await screen.findByRole("button", { name: "Delete" }));

			expect(await screen.findByText(text)).toBeInTheDocument();
			await waitFor(() =>
				expect(screen.queryAllByRole("radio")).toHaveLength(hasFilter ? 5 : 0),
			);
		},
	);

	it("requests fresh URLs once when thumbnails have expired", async () => {
		renderGallery();
		await waitFor(() => expect(thumbs()).toHaveLength(4));
		const images = screen.getAllByRole("img");

		for (const image of images) fireEvent.error(image);
		await waitFor(() => expect(server.listPhotosPage).toHaveBeenCalledTimes(2));
		await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
		for (const image of images) fireEvent.error(image);
		await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
		expect(server.listPhotosPage).toHaveBeenCalledTimes(2);
	});
});

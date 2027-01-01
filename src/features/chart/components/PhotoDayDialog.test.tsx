import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoDayDialog } from "./PhotoDayDialog";

const mocks = vi.hoisted(() => ({ listPhotosForDay: vi.fn() }));

vi.mock("#/features/photos/server/photos", () => ({
	listPhotoDays: vi.fn(),
	listPhotosForDay: mocks.listPhotosForDay,
}));
vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => ({ data: { user: { id: "user-a" } } }),
	},
}));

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
const IMAGE_NAME = "Progress on January 1, 2026";

/** Renders with a fresh query client that does not retry. */
function renderWithClient(ui: ReactNode) {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	return render(ui, {
		wrapper: ({ children }) => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		),
	});
}

describe("PhotoDayDialog", () => {
	beforeEach(() => {
		mocks.listPhotosForDay.mockReset();
		mocks.listPhotosForDay.mockResolvedValue([photo]);
	});

	it("shows a loading state and then every photo of the day", async () => {
		let resolve: (photos: unknown[]) => void = () => {};
		mocks.listPhotosForDay.mockReturnValue(
			new Promise((done) => {
				resolve = done;
			}),
		);
		renderWithClient(
			<PhotoDayDialog date="2026-01-01" onOpenChange={vi.fn()} />,
		);

		expect(
			screen.getByRole("dialog", { name: "January 1, 2026" }),
		).toHaveAccessibleDescription("Loading...");
		expect(screen.queryByRole("img")).not.toBeInTheDocument();

		resolve([photo, { ...photo, id: "photo-2" }]);

		expect(
			await screen.findAllByRole("img", { name: IMAGE_NAME }),
		).toHaveLength(2);
		expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
			"2 photos on this day",
		);
		expect(mocks.listPhotosForDay).toHaveBeenCalledExactlyOnceWith({
			data: { date: "2026-01-01" },
		});
	});

	it("requests nothing while closed", () => {
		renderWithClient(<PhotoDayDialog date={null} onOpenChange={vi.fn()} />);

		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(mocks.listPhotosForDay).not.toHaveBeenCalled();
	});

	it("offers a retry when loading fails", async () => {
		mocks.listPhotosForDay.mockRejectedValueOnce(new Error("offline"));
		renderWithClient(
			<PhotoDayDialog date="2026-01-01" onOpenChange={vi.fn()} />,
		);

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Couldn't load your data.",
		);
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));

		expect(
			await screen.findByRole("img", { name: IMAGE_NAME }),
		).toBeInTheDocument();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});

	it("explains when the day has no photos anymore", async () => {
		mocks.listPhotosForDay.mockResolvedValue([]);
		renderWithClient(
			<PhotoDayDialog date="2026-01-01" onOpenChange={vi.fn()} />,
		);

		expect(
			await screen.findByText("No photos on this day"),
		).toBeInTheDocument();
	});

	it("uses thumbnails, decodes asynchronously, and reserves the aspect ratio", async () => {
		mocks.listPhotosForDay.mockResolvedValue([
			{ ...photo, thumbUrl: "https://signed.example/thumb-1" },
		]);
		renderWithClient(
			<PhotoDayDialog date="2026-01-01" onOpenChange={vi.fn()} />,
		);

		const image = await screen.findByRole("img", { name: IMAGE_NAME });
		expect(image).toHaveAttribute("src", "https://signed.example/thumb-1");
		expect(image).toHaveAttribute("decoding", "async");
		expect(image).toHaveAttribute("width", "300");
		expect(image).toHaveAttribute("height", "400");
	});

	it("links every photo to its full-size original in a new tab", async () => {
		mocks.listPhotosForDay.mockResolvedValue([
			{ ...photo, thumbUrl: "https://signed.example/thumb-1" },
			{ ...photo, id: "photo-2", url: "https://signed.example/photo-2" },
		]);
		renderWithClient(
			<PhotoDayDialog date="2026-01-01" onOpenChange={vi.fn()} />,
		);

		const link = await screen.findByRole("link", {
			name: `${IMAGE_NAME} Photo 1 of 2: open full size (opens in a new tab)`,
		});
		expect(link).toHaveAttribute("href", "https://signed.example/photo-1");
		expect(link).toHaveAttribute("target", "_blank");
		expect(link).toHaveAttribute("rel", "noopener noreferrer");
		expect(screen.getByRole("link", { name: /Photo 2 of 2/ })).toHaveAttribute(
			"href",
			"https://signed.example/photo-2",
		);
	});

	it("returns focus to the chart trigger after closing", async () => {
		const trigger = document.createElement("button");
		document.body.append(trigger);
		const { rerender } = renderWithClient(
			<PhotoDayDialog date={null} onOpenChange={vi.fn()} />,
		);
		trigger.focus();

		rerender(<PhotoDayDialog date="2026-01-01" onOpenChange={vi.fn()} />);
		expect(screen.getByRole("dialog")).toBeInTheDocument();

		rerender(<PhotoDayDialog date={null} onOpenChange={vi.fn()} />);

		await waitFor(() => expect(trigger).toHaveFocus());
		trigger.remove();
	});
});

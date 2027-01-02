import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "#/lib/errors";
import { overwriteGetLocale } from "#/paraglide/runtime";
import {
	PhotoCompare,
	pickDefaultComparePair,
	resolveComparePair,
} from "./PhotoCompare";
import { photoOptionLabel } from "./photo-labels";

const mocks = vi.hoisted(() => ({
	photos: [] as Array<{
		id: string;
		takenOn: string;
		url: string;
	}>,
	entries: [] as Array<{ date: string; weightKg: number }>,
	pickerError: false,
	refetchPicker: vi.fn(),
	usePhoto: vi.fn(),
	refetchPhoto: vi.fn(),
}));

vi.mock("../queries", () => ({
	usePhotoPickerOptions: () => ({
		data: mocks.pickerError ? undefined : mocks.photos,
		isError: mocks.pickerError,
		isFetching: false,
		refetch: mocks.refetchPicker,
	}),
	usePhoto: mocks.usePhoto,
}));

vi.mock("#/features/weights/queries", () => ({
	useWeights: () => ({ data: mocks.entries, isLoading: false }),
}));

vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => "KG",
}));

/** Builds the result of the single photo query. */
function photoResult(overrides: Record<string, unknown> = {}) {
	return {
		data: undefined,
		error: null,
		isError: false,
		isFetching: false,
		refetch: mocks.refetchPhoto,
		...overrides,
	};
}

const photos = [
	{
		id: "photo-1",
		s3Key: "users/user-a/photos/photo-1.jpg",
		takenOn: "2026-02-01",
		weightEntryId: null,
		contentType: "image/jpeg",
		sizeBytes: 1000,
		createdAt: "2026-02-01T00:00:00.000Z",
		url: "https://signed.example/photo-1",
	},
	{
		id: "photo-2",
		s3Key: "users/user-a/photos/photo-2.jpg",
		takenOn: "2026-01-01",
		weightEntryId: null,
		contentType: "image/jpeg",
		sizeBytes: 1000,
		createdAt: "2026-01-01T00:00:00.000Z",
		url: "https://signed.example/photo-2",
	},
];

describe("PhotoCompare", () => {
	beforeEach(() => {
		mocks.photos = photos;
		mocks.pickerError = false;
		mocks.refetchPicker.mockReset().mockResolvedValue(undefined);
		mocks.refetchPhoto.mockReset().mockResolvedValue(undefined);
		mocks.usePhoto.mockReset().mockImplementation((id: string | null) =>
			photoResult({
				data: mocks.photos.find((photo) => photo.id === id),
			}),
		);
		mocks.entries = [
			{ date: "2026-01-01", weightKg: 80 },
			{ date: "2026-02-01", weightKg: 75 },
		];
	});

	it("compares two photos side by side", async () => {
		render(<PhotoCompare />);

		fireEvent.click(screen.getByRole("button", { name: "Compare" }));

		expect(await screen.findByRole("dialog")).toBeInTheDocument();
		expect(
			screen.getByRole("img", { name: "Progress on February 1, 2026" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("img", { name: "Progress on January 1, 2026" }),
		).toBeInTheDocument();
	});

	it("shows each photo's weight, the delta, and the number of days", async () => {
		render(<PhotoCompare />);

		fireEvent.click(screen.getByRole("button", { name: "Compare" }));

		expect(await screen.findByRole("dialog")).toBeInTheDocument();
		expect(screen.getByText("80.0 kg")).toBeInTheDocument();
		expect(screen.getByText("75.0 kg")).toBeInTheDocument();
		expect(screen.getByText("-5.0 kg")).toBeInTheDocument();
		expect(screen.getByText("31 days")).toBeInTheDocument();
	});

	it("shows a dash and no delta when a date has no weight", async () => {
		mocks.entries = [{ date: "2026-01-01", weightKg: 80 }];
		render(<PhotoCompare />);

		fireEvent.click(screen.getByRole("button", { name: "Compare" }));

		expect(await screen.findByRole("dialog")).toBeInTheDocument();
		expect(screen.getByText("80.0 kg")).toBeInTheDocument();
		expect(screen.queryByText("-5.0 kg")).not.toBeInTheDocument();
		expect(screen.getAllByText("—").length).toBeGreaterThan(0);
		expect(
			screen.getAllByTitle("No weight on this day or within 3 days of it")
				.length,
		).toBeGreaterThan(0);
	});

	it("uses a weight from a neighbouring day and names its date", async () => {
		mocks.entries = [
			{ date: "2026-01-03", weightKg: 80 },
			{ date: "2026-02-01", weightKg: 75 },
		];
		render(<PhotoCompare />);

		fireEvent.click(screen.getByRole("button", { name: "Compare" }));

		expect(await screen.findByRole("dialog")).toBeInTheDocument();
		expect(screen.getByText("80.0 kg on Jan 3, 2026")).toBeInTheDocument();
		expect(screen.getByText("75.0 kg")).toBeInTheDocument();
		expect(screen.getByText("-5.0 kg")).toBeInTheDocument();
		// The days still count between the photos.
		expect(screen.getByText("31 days")).toBeInTheDocument();
	});

	it("labels compare options with date and angle", () => {
		expect(photoOptionLabel({ takenOn: "2027-01-02", angle: "FRONT" })).toBe(
			"Jan 2, 2027 · Front",
		);
		expect(photoOptionLabel({ takenOn: "2027-01-02", angle: null })).toBe(
			"Jan 2, 2027 · No angle",
		);
	});

	it("localizes the compare option date in German", () => {
		overwriteGetLocale(() => "de");
		try {
			const label = photoOptionLabel({ takenOn: "2027-01-02", angle: null });
			expect(label).toContain("2. Jan. 2027");
			expect(label).not.toContain("2027-01-02");
		} finally {
			overwriteGetLocale(() => "en");
		}
	});

	it("disables the photo already selected on the other side", async () => {
		render(<PhotoCompare />);

		fireEvent.click(screen.getByRole("button", { name: "Compare" }));
		await screen.findByRole("dialog");
		fireEvent.pointerDown(screen.getByRole("combobox", { name: "Photo A" }), {
			button: 0,
			pointerType: "mouse",
		});

		const option = await screen.findByRole("option", {
			name: "Feb 1, 2026 · No angle",
		});
		expect(option).toHaveAttribute("aria-disabled", "true");
	});

	it("switches between side-by-side and slider views", async () => {
		render(<PhotoCompare />);

		fireEvent.click(screen.getByRole("button", { name: "Compare" }));
		await screen.findByRole("dialog");
		expect(screen.queryByRole("slider")).not.toBeInTheDocument();

		fireEvent.click(screen.getByRole("radio", { name: "Slider" }));
		const slider = screen.getByRole("slider", { name: "Slider position" });
		expect(slider).toHaveAttribute("type", "range");
		expect(slider).toHaveValue("50");
		expect(screen.getByText("-5.0 kg")).toBeInTheDocument();

		fireEvent.change(slider, { target: { value: "75" } });
		expect(slider).toHaveValue("75");

		fireEvent.click(screen.getByRole("radio", { name: "Side by side" }));
		expect(screen.queryByRole("slider")).not.toBeInTheDocument();
	});

	it("preselects two photos with the same angle when available", () => {
		expect(
			pickDefaultComparePair([
				{ id: "side-new", angle: "SIDE" },
				{ id: "front-new", angle: "FRONT" },
				{ id: "side-old", angle: "SIDE" },
				{ id: "front-old", angle: "FRONT" },
			]),
		).toEqual({ leftId: "side-old", rightId: "side-new" });
		expect(
			pickDefaultComparePair([
				{ id: "new", angle: null },
				{ id: "old", angle: undefined },
			]),
		).toEqual({ leftId: "old", rightId: "new" });
	});

	it("returns focus to the compare button after closing the dialog", async () => {
		render(<PhotoCompare />);
		const trigger = screen.getByRole("button", { name: "Compare" });
		trigger.focus();
		fireEvent.click(trigger);
		const dialog = await screen.findByRole("dialog");

		fireEvent.keyDown(dialog, { key: "Escape" });

		await waitFor(() =>
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
		);
		await waitFor(() => expect(trigger).toHaveFocus());
	});

	it("is disabled with fewer than two photos", () => {
		mocks.photos = [photos[0]];
		render(<PhotoCompare />);

		expect(screen.getByRole("button", { name: "Compare" })).toBeDisabled();
	});

	it("loads only the two selected photos, and only while open", async () => {
		mocks.photos = [...photos, { ...photos[1], id: "photo-3" }];
		render(<PhotoCompare />);
		expect(mocks.usePhoto.mock.calls.every(([id]) => id === null)).toBe(true);

		fireEvent.click(screen.getByRole("button", { name: "Compare" }));
		await screen.findByRole("dialog");
		const requested = mocks.usePhoto.mock.calls.map(([id]) => id);
		expect(new Set(requested)).toEqual(new Set([null, "photo-1", "photo-2"]));
	});

	it("shows a loading state per photo and no slider until both are loaded", async () => {
		mocks.usePhoto.mockImplementation((id: string | null) =>
			photoResult({ data: id === "photo-1" ? photos[0] : undefined }),
		);
		render(<PhotoCompare />);
		fireEvent.click(screen.getByRole("button", { name: "Compare" }));
		await screen.findByRole("dialog");

		expect(screen.getAllByRole("img")).toHaveLength(1);
		expect(screen.getByText("Loading...")).toBeInTheDocument();
		// Dates and the delta come from the options and need no image.
		expect(screen.getByText("-5.0 kg")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("radio", { name: "Slider" }));
		expect(screen.queryByRole("slider")).not.toBeInTheDocument();
	});

	it("offers a retry when a photo fails to load", async () => {
		mocks.usePhoto.mockImplementation((id: string | null) =>
			id === "photo-2"
				? photoResult({ isError: true, error: new Error("offline") })
				: photoResult({ data: photos[0] }),
		);
		render(<PhotoCompare />);
		fireEvent.click(screen.getByRole("button", { name: "Compare" }));
		await screen.findByRole("dialog");

		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		expect(mocks.refetchPhoto).toHaveBeenCalledOnce();
		expect(mocks.refetchPicker).not.toHaveBeenCalled();
	});

	it("reports a deleted photo and replaces it once the options refresh", async () => {
		mocks.photos = [...photos, { ...photos[1], id: "photo-3" }];
		mocks.usePhoto.mockImplementation((id: string | null) =>
			id === "photo-2"
				? photoResult({
						isError: true,
						error: new AppError("Not found", "NOT_FOUND"),
					})
				: photoResult({ data: mocks.photos.find((p) => p.id === id) }),
		);
		const { rerender } = render(<PhotoCompare />);
		fireEvent.click(screen.getByRole("button", { name: "Compare" }));
		await screen.findByRole("dialog");

		expect(
			screen.getByText("This photo is no longer available."),
		).toBeInTheDocument();
		expect(mocks.refetchPicker).toHaveBeenCalledOnce();

		mocks.photos = mocks.photos.filter((photo) => photo.id !== "photo-2");
		rerender(<PhotoCompare />);
		expect(
			screen.queryByText("This photo is no longer available."),
		).not.toBeInTheDocument();
		expect(screen.getAllByRole("img")).toHaveLength(2);
	});

	it("opens with a retry when the options failed to load", async () => {
		mocks.pickerError = true;
		render(<PhotoCompare />);
		fireEvent.click(screen.getByRole("button", { name: "Compare" }));
		await screen.findByRole("dialog");

		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		expect(mocks.refetchPicker).toHaveBeenCalledOnce();
	});

	it("keeps the remaining photo when its partner was deleted", () => {
		const options = [
			{ id: "side", angle: "SIDE" as const },
			{ id: "front-new", angle: "FRONT" as const },
			{ id: "front-old", angle: "FRONT" as const },
		];

		expect(
			resolveComparePair(options, { leftId: "gone", rightId: "front-old" }),
		).toEqual({ leftId: "front-new", rightId: "front-old" });
		expect(
			resolveComparePair(options, { leftId: "side", rightId: "gone" }),
		).toEqual({ leftId: "side", rightId: "front-new" });
	});
});

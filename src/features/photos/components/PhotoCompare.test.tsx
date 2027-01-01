import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoCompare, pickDefaultComparePair } from "./PhotoCompare";
import { photoOptionLabel } from "./photo-labels";

const mocks = vi.hoisted(() => ({
	photos: [] as Array<{
		id: string;
		takenOn: string;
		url: string;
	}>,
	entries: [] as Array<{ date: string; weightKg: number }>,
}));

vi.mock("../queries", () => ({
	usePhotos: () => ({ data: mocks.photos, isLoading: false }),
}));

vi.mock("#/features/weights/queries", () => ({
	useWeights: () => ({ data: mocks.entries, isLoading: false }),
}));

vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => "KG",
}));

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
			screen.getAllByTitle("No weight logged on this day").length,
		).toBeGreaterThan(0);
	});

	it("labels compare options with date and angle", () => {
		expect(photoOptionLabel({ takenOn: "2027-01-02", angle: "FRONT" })).toBe(
			"2027-01-02 · Front",
		);
		expect(photoOptionLabel({ takenOn: "2027-01-02", angle: null })).toBe(
			"2027-01-02 · Untagged",
		);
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
			name: "2026-02-01 · Untagged",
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
});

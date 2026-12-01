import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoCompare } from "./PhotoCompare";

const mocks = vi.hoisted(() => ({
	photos: [] as Array<{
		id: string;
		takenOn: string;
		url: string;
	}>,
}));

vi.mock("../queries", () => ({
	usePhotos: () => ({ data: mocks.photos, isLoading: false }),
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

	it("is disabled with fewer than two photos", () => {
		mocks.photos = [photos[0]];
		render(<PhotoCompare />);

		expect(screen.getByRole("button", { name: "Compare" })).toBeDisabled();
	});
});

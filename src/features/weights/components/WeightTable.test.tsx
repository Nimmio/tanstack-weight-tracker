import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WeightTable } from "./WeightTable";

const mocks = vi.hoisted(() => ({
	update: vi.fn(),
	remove: vi.fn(),
}));

vi.mock("../queries", () => ({
	useUpdateWeight: () => ({ mutateAsync: mocks.update, isPending: false }),
	useRemoveWeight: () => ({ mutateAsync: mocks.remove, isPending: false }),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@tanstack/react-query")>();
	return { ...actual, useQueryClient: () => ({ invalidateQueries: vi.fn() }) };
});

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => ({ data: { user: { id: "user-a" } } }),
	},
}));

vi.mock("#/features/photos/queries", () => ({
	photosKeys: { list: (userId: string) => ["photos", userId] },
}));

vi.mock("#/features/photos/upload-photo", () => ({
	uploadPhotoFile: vi.fn(),
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));

const entries = [
	{
		id: "entry-1",
		date: "2026-01-02",
		weightKg: 72.4,
		note: "Morning",
		createdAt: "2026-01-02T00:00:00.000Z",
		updatedAt: "2026-01-02T00:00:00.000Z",
	},
	{
		id: "entry-2",
		date: "2026-01-01",
		weightKg: 73,
		note: null,
		createdAt: "2026-01-01T00:00:00.000Z",
		updatedAt: "2026-01-01T00:00:00.000Z",
	},
];

describe("WeightTable", () => {
	it("renders entries in the user's unit", () => {
		render(<WeightTable entries={entries} unit="LB" />);

		expect(screen.getAllByText("159.6 lb").length).toBeGreaterThan(0);
		expect(screen.getAllByText("160.9 lb").length).toBeGreaterThan(0);
	});

	it("edits an entry", async () => {
		mocks.update.mockResolvedValue({});
		render(<WeightTable entries={entries} unit="KG" />);

		fireEvent.click(
			screen.getAllByRole("button", {
				name: "Edit entry from 2026-01-02",
			})[0],
		);
		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value: "70.5" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Update entry" }));

		await waitFor(() => {
			expect(mocks.update).toHaveBeenCalledWith({
				id: "entry-1",
				date: "2026-01-02",
				weightKg: 70.5,
				note: "Morning",
			});
		});
	});

	it("asks for confirmation before deleting", async () => {
		mocks.remove.mockResolvedValue({ removed: true });
		render(<WeightTable entries={entries} unit="KG" />);

		fireEvent.click(
			screen.getAllByRole("button", {
				name: "Delete entry from 2026-01-02",
			})[0],
		);
		expect(await screen.findByText("Delete this entry?")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));

		await waitFor(() => {
			expect(mocks.remove).toHaveBeenCalledWith("entry-1");
		});
	});

	it("truncates long notes with a tooltip", () => {
		const longNote = "a".repeat(200);
		render(
			<WeightTable entries={[{ ...entries[0], note: longNote }]} unit="KG" />,
		);

		const note = screen
			.getAllByText(longNote)
			.find((element) => element.getAttribute("title") === longNote);
		expect(note).toBeDefined();
		expect(note).toHaveClass("truncate");
	});

	it("shows an empty state", () => {
		render(<WeightTable entries={[]} unit="KG" />);

		expect(
			screen.getAllByText("No weight entries yet.").length,
		).toBeGreaterThan(0);
	});
});

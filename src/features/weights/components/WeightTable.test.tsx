import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { m } from "#/paraglide/messages";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { WeightTable } from "./WeightTable";

const mocks = vi.hoisted(() => ({
	update: vi.fn(),
	remove: vi.fn(),
	create: vi.fn(),
	relink: vi.fn(),
	toastSuccess: vi.fn(),
	photos: [] as Array<{ id: string; weightEntryId: string | null }>,
}));

vi.mock("../queries", () => ({
	useUpdateWeight: () => ({ mutateAsync: mocks.update, isPending: false }),
	useRemoveWeight: () => ({ mutateAsync: mocks.remove, isPending: false }),
	useCreateWeight: () => ({ mutateAsync: mocks.create, isPending: false }),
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
	usePhotos: () => ({ data: mocks.photos }),
}));

vi.mock("#/features/photos/server/photos", () => ({
	relinkPhotos: mocks.relink,
}));

vi.mock("#/features/photos/upload-photo", () => ({
	uploadPhotoFile: vi.fn(),
}));

vi.mock("sonner", () => ({
	toast: { success: mocks.toastSuccess, error: vi.fn() },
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
	beforeEach(() => {
		mocks.update.mockReset();
		mocks.remove.mockReset();
		mocks.create.mockReset();
		mocks.relink.mockReset();
		mocks.toastSuccess.mockReset();
		mocks.photos = [];
	});

	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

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
				name: /Edit entry from/,
			})[0],
		);
		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value: "70.5" },
		});
		fireEvent.click(screen.getByRole("button", { name: m.update_entry() }));

		await waitFor(() => {
			expect(mocks.update).toHaveBeenCalledWith({
				id: "entry-1",
				date: "2026-01-02",
				weightKg: 70.5,
				note: "Morning",
			});
		});
	});

	it("translates the edit submit label in German", async () => {
		overwriteGetLocale(() => "de");
		render(<WeightTable entries={entries} unit="KG" />);

		fireEvent.click(
			screen.getAllByRole("button", {
				name: /Eintrag vom/,
			})[0],
		);

		expect(
			screen.getByRole("button", { name: "Eintrag aktualisieren" }),
		).toBeInTheDocument();
	});

	it("deletes immediately and offers an undo", async () => {
		mocks.remove.mockResolvedValue({ removed: true });
		mocks.create.mockResolvedValue({});
		render(<WeightTable entries={entries} unit="KG" />);

		fireEvent.click(
			screen.getAllByRole("button", {
				name: /Delete entry from/,
			})[0],
		);

		await waitFor(() => {
			expect(mocks.remove).toHaveBeenCalledWith("entry-1");
		});
		expect(screen.queryByText("Delete this entry?")).not.toBeInTheDocument();

		const options = mocks.toastSuccess.mock.calls.at(-1)?.[1] as {
			action: { label: string; onClick: () => void };
		};
		expect(options.action.label).toBe("Undo");
		options.action.onClick();

		await waitFor(() => {
			expect(mocks.create).toHaveBeenCalledWith({
				date: "2026-01-02",
				weightKg: 72.4,
				note: "Morning",
			});
		});
	});

	it("re-links photos when undo restores an entry", async () => {
		mocks.remove.mockResolvedValue({ removed: true });
		mocks.create.mockResolvedValue({ id: "entry-restored" });
		mocks.relink.mockResolvedValue({ linked: 1 });
		mocks.photos = [{ id: "photo-1", weightEntryId: "entry-1" }];
		render(<WeightTable entries={entries} unit="KG" />);

		fireEvent.click(
			screen.getAllByRole("button", {
				name: /Delete entry from/,
			})[0],
		);
		await waitFor(() => {
			expect(mocks.remove).toHaveBeenCalledWith("entry-1");
		});

		const options = mocks.toastSuccess.mock.calls.at(-1)?.[1] as {
			action: { onClick: () => void };
		};
		options.action.onClick();

		await waitFor(() => {
			expect(mocks.relink).toHaveBeenCalledWith({
				data: {
					photoIds: ["photo-1"],
					weightEntryId: "entry-restored",
				},
			});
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

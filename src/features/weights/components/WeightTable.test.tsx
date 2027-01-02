import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { m } from "#/paraglide/messages";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { computeChanges } from "../changes";
import { WeightTable } from "./WeightTable";

const mocks = vi.hoisted(() => ({
	update: vi.fn(),
	remove: vi.fn(),
	create: vi.fn(),
	relink: vi.fn(),
	toastSuccess: vi.fn(),
	toastError: vi.fn(),
	uploadPhoto: vi.fn(),
	photosByEntry: new Map<string, string[]>(),
	findLinkedPhotos: vi.fn(),
	history: undefined as
		| Array<{ id: string; date: string; weightKg: number }>
		| undefined,
}));

vi.mock("../queries", () => ({
	useWeights: () => ({ data: mocks.history }),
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
}));

vi.mock("../hooks/usePhotosByEntry", () => ({
	usePhotosByEntry: () => mocks.findLinkedPhotos,
}));

vi.mock("#/features/photos/server/photos", () => ({
	relinkPhotos: mocks.relink,
}));

vi.mock("../upload-entry-photo", () => ({
	uploadEntryPhoto: mocks.uploadPhoto,
}));

vi.mock("sonner", () => ({
	toast: { success: mocks.toastSuccess, error: mocks.toastError },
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
		mocks.history = undefined;
		mocks.update.mockReset();
		mocks.remove.mockReset();
		mocks.create.mockReset();
		mocks.relink.mockReset();
		mocks.toastSuccess.mockReset();
		mocks.toastError.mockReset();
		mocks.photosByEntry = new Map();
		mocks.findLinkedPhotos
			.mockReset()
			.mockImplementation(
				async (id: string) => mocks.photosByEntry.get(id) ?? [],
			);
	});

	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it("renders entries in the user's unit", () => {
		render(
			<WeightTable
				entries={entries}
				unit="LB"
				changes={computeChanges(entries)}
			/>,
		);

		expect(screen.getAllByText("159.6 lb").length).toBeGreaterThan(0);
		expect(screen.getAllByText("160.9 lb").length).toBeGreaterThan(0);
	});

	it("edits an entry", async () => {
		mocks.update.mockResolvedValue({});
		render(
			<WeightTable
				entries={entries}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);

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

	it("hands a photo added while editing to the upload", async () => {
		mocks.update.mockResolvedValue({ id: "entry-1" });
		render(
			<WeightTable
				entries={entries}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);
		const file = new File(["image"], "progress.jpg", { type: "image/jpeg" });

		fireEvent.click(
			screen.getAllByRole("button", { name: /Edit entry from/ })[0],
		);
		fireEvent.click(screen.getByRole("button", { name: m.photo() }));
		fireEvent.change(screen.getByLabelText(m.progress_photo_optional()), {
			target: { files: [file] },
		});
		fireEvent.click(screen.getByRole("button", { name: m.update_entry() }));

		await waitFor(() =>
			expect(mocks.uploadPhoto).toHaveBeenCalledWith(
				{ file, takenOn: "2026-01-02", weightEntryId: "entry-1" },
				expect.any(Function),
			),
		);
		expect(mocks.update.mock.calls[0][0]).not.toHaveProperty("photoFile");
	});

	it("compares an edit with the full history, not with itself", async () => {
		mocks.history = [
			{ id: "entry-1", date: "2026-01-02", weightKg: 72.4 },
			{ id: "hidden", date: "2026-01-01", weightKg: 73 },
		];
		render(
			<WeightTable
				entries={[entries[0]]}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);
		fireEvent.click(
			screen.getAllByRole("button", { name: /Edit entry from/ })[0],
		);
		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value: "27.4" },
		});
		fireEvent.click(screen.getByRole("button", { name: m.update_entry() }));

		expect(await screen.findByRole("alert")).toHaveTextContent("73.0 kg");
		expect(mocks.update).not.toHaveBeenCalled();
	});

	it("sends null when the note is cleared", async () => {
		mocks.update.mockResolvedValue({});
		render(
			<WeightTable
				entries={entries}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);

		fireEvent.click(
			screen.getAllByRole("button", { name: /Edit entry from/ })[0],
		);
		fireEvent.change(screen.getByLabelText("Note (optional)"), {
			target: { value: "" },
		});
		fireEvent.click(screen.getByRole("button", { name: m.update_entry() }));

		await waitFor(() => {
			expect(mocks.update).toHaveBeenCalledWith({
				id: "entry-1",
				date: "2026-01-02",
				weightKg: 72.4,
				note: null,
			});
		});
	});

	it("translates the edit submit label in German", async () => {
		overwriteGetLocale(() => "de");
		render(
			<WeightTable
				entries={entries}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);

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
		render(
			<WeightTable
				entries={entries}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);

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
			duration: number;
			action: { label: string; onClick: () => void };
		};
		expect(options.duration).toBe(8000);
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
		mocks.photosByEntry = new Map([["entry-1", ["photo-1"]]]);
		render(
			<WeightTable
				entries={entries}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);

		fireEvent.click(
			screen.getAllByRole("button", {
				name: /Delete entry from/,
			})[0],
		);
		await waitFor(() => {
			expect(mocks.remove).not.toHaveBeenCalled();
		});
		fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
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

	it("asks for confirmation before deleting an entry with photos", async () => {
		mocks.photosByEntry = new Map([["entry-1", ["photo-1"]]]);
		render(
			<WeightTable
				entries={entries}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);

		fireEvent.click(
			screen.getAllByRole("button", {
				name: /Delete entry from/,
			})[0],
		);

		expect(
			await screen.findByText("Delete entry with photos?"),
		).toBeInTheDocument();
		expect(mocks.remove).not.toHaveBeenCalled();
	});

	it("waits for the photo lookup before deleting", async () => {
		let resolve: (ids: string[]) => void = () => {};
		mocks.findLinkedPhotos.mockReturnValue(
			new Promise<string[]>((done) => {
				resolve = done;
			}),
		);
		render(
			<WeightTable
				entries={entries}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);

		const button = screen.getAllByRole("button", {
			name: /Delete entry from/,
		})[0];
		fireEvent.click(button);
		fireEvent.click(button);
		expect(mocks.findLinkedPhotos).toHaveBeenCalledOnce();
		expect(mocks.remove).not.toHaveBeenCalled();

		resolve(["photo-1"]);
		expect(
			await screen.findByText("Delete entry with photos?"),
		).toBeInTheDocument();
		expect(mocks.remove).not.toHaveBeenCalled();
	});

	it("asks for confirmation when the photo lookup fails", async () => {
		mocks.findLinkedPhotos.mockRejectedValue(new Error("offline"));
		mocks.remove.mockResolvedValue({ removed: true });
		render(
			<WeightTable
				entries={entries}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);

		fireEvent.click(
			screen.getAllByRole("button", { name: /Delete entry from/ })[0],
		);
		expect(
			await screen.findByText(/couldn't check whether photos are linked/),
		).toBeInTheDocument();
		expect(mocks.remove).not.toHaveBeenCalled();

		fireEvent.click(screen.getByRole("button", { name: "Delete" }));
		await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith("entry-1"));
	});

	it("reports when photos cannot be re-linked after undo", async () => {
		mocks.remove.mockResolvedValue({ removed: true });
		mocks.create.mockResolvedValue({ id: "entry-restored" });
		mocks.relink.mockRejectedValue(new Error("relink failed"));
		mocks.photosByEntry = new Map([["entry-1", ["photo-1"]]]);
		render(
			<WeightTable
				entries={entries}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);

		fireEvent.click(
			screen.getAllByRole("button", {
				name: /Delete entry from/,
			})[0],
		);
		fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
		await waitFor(() => {
			expect(mocks.remove).toHaveBeenCalledWith("entry-1");
		});

		const options = mocks.toastSuccess.mock.calls.at(-1)?.[1] as {
			action: { onClick: () => void };
		};
		options.action.onClick();

		await waitFor(() => {
			expect(mocks.toastError).toHaveBeenCalledWith(
				"Weight restored, but the photos could not be linked to it",
			);
		});
	});

	it("computes the same deltas for newest-first and oldest-first order", () => {
		const ascending = [entries[1], entries[0]];
		const newestFirst = computeChanges(entries);
		const oldestFirst = computeChanges(ascending);

		expect(newestFirst.get("entry-1")).toBeCloseTo(-0.6);
		expect(newestFirst.get("entry-2")).toBeNull();
		expect(oldestFirst.get("entry-1")).toBeCloseTo(-0.6);
		expect(oldestFirst.get("entry-2")).toBeNull();
	});

	it("renders the same delta in newest-first and oldest-first rows", () => {
		const { unmount } = render(
			<WeightTable
				entries={entries}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);
		expect(screen.getAllByText("-0.6 kg").length).toBeGreaterThan(0);
		unmount();

		render(
			<WeightTable
				entries={[entries[1], entries[0]]}
				unit="KG"
				changes={computeChanges(entries)}
			/>,
		);
		expect(screen.getAllByText("-0.6 kg").length).toBeGreaterThan(0);
	});

	it("keeps the delta for the first entry of a filtered month", () => {
		const december = {
			id: "entry-dec",
			date: "2025-12-20",
			weightKg: 74,
			note: null,
			createdAt: "2025-12-20T00:00:00.000Z",
			updatedAt: "2025-12-20T00:00:00.000Z",
		};
		const full = [...entries, december];
		const january = entries
			.filter((entry) => entry.date.startsWith("2026-01"))
			.map((entry) => ({ ...entry, note: entry.note ?? "Logged" }));
		render(
			<WeightTable
				entries={january}
				unit="KG"
				changes={computeChanges(full)}
			/>,
		);

		// entry-2 (Jan 1) changed by -1.0 kg from the December entry, not "—".
		expect(screen.getAllByText("-1.0 kg").length).toBeGreaterThan(0);
		expect(screen.queryByText("—")).not.toBeInTheDocument();
	});

	it("shows ±0 kg and a screen-reader label on mobile cards", () => {
		const { container } = render(
			<WeightTable
				entries={[{ ...entries[0], weightKg: 72.4 }]}
				unit="KG"
				changes={new Map([["entry-1", 0]])}
			/>,
		);

		expect(screen.getAllByText(/±0\.0 kg/).length).toBeGreaterThan(0);
		expect(container.querySelectorAll(".sr-only").length).toBeGreaterThan(0);
	});

	it("truncates long notes with a tooltip", () => {
		const longNote = "a".repeat(200);
		render(
			<WeightTable
				entries={[{ ...entries[0], note: longNote }]}
				unit="KG"
				changes={computeChanges([entries[0]])}
			/>,
		);

		const note = screen
			.getAllByText(longNote)
			.find((element) => element.getAttribute("title") === longNote);
		expect(note).toBeDefined();
		expect(note).toHaveClass("truncate");
	});

	it("shows an empty state", () => {
		render(<WeightTable entries={[]} unit="KG" changes={new Map()} />);

		expect(
			screen.getAllByText("No weight entries yet.").length,
		).toBeGreaterThan(0);
	});
});

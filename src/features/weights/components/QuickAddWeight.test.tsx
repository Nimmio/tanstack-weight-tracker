import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { todayIso } from "#/lib/dates";
import { QuickAddWeight } from "./QuickAddWeight";

const mocks = vi.hoisted(() => ({
	entries: [] as Array<{
		id: string;
		date: string;
		weightKg: number;
		note: string | null;
		createdAt: string;
		updatedAt: string;
	}>,
	create: vi.fn(),
	update: vi.fn(),
	uploadPhoto: vi.fn(),
	toastError: vi.fn(),
}));

vi.mock("#/hooks/use-media-query", () => ({
	useMediaQuery: () => true,
}));

vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => "KG",
}));

vi.mock("../queries", () => ({
	useWeights: () => ({ data: mocks.entries }),
	useCreateWeight: () => ({ mutateAsync: mocks.create, isPending: false }),
	useUpdateWeight: () => ({ mutateAsync: mocks.update, isPending: false }),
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
	uploadPhotoFile: mocks.uploadPhoto,
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: mocks.toastError },
}));

describe("QuickAddWeight", () => {
	it("adds a weight for today", async () => {
		mocks.entries = [];
		mocks.create.mockResolvedValue({});
		render(<QuickAddWeight />);

		fireEvent.click(screen.getByRole("button", { name: /Add weight/ }));
		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value: "72.4" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save weight" }));

		await waitFor(() => {
			expect(mocks.create).toHaveBeenCalledWith({
				date: todayIso(),
				weightKg: 72.4,
			});
		});
	});

	it("asks before replacing an existing date", async () => {
		mocks.entries = [
			{
				id: "entry-1",
				date: todayIso(),
				weightKg: 70,
				note: null,
				createdAt: "2026-01-01T00:00:00.000Z",
				updatedAt: "2026-01-01T00:00:00.000Z",
			},
		];
		mocks.update.mockResolvedValue({});
		render(<QuickAddWeight />);

		fireEvent.click(screen.getByRole("button", { name: /Add weight/ }));
		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value: "71" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save weight" }));

		expect(await screen.findByText("Update instead?")).toBeInTheDocument();
		expect(mocks.create).not.toHaveBeenCalled();

		fireEvent.click(screen.getByRole("button", { name: "Update entry" }));

		await waitFor(() => {
			expect(mocks.update).toHaveBeenCalledWith({
				id: "entry-1",
				date: todayIso(),
				weightKg: 71,
			});
		});
	});

	it("keeps the weight and offers retry when the photo fails", async () => {
		mocks.entries = [];
		mocks.create.mockResolvedValue({ id: "entry-new" });
		mocks.uploadPhoto.mockRejectedValue(new Error("network down"));
		render(<QuickAddWeight />);

		fireEvent.click(screen.getByRole("button", { name: /Add weight/ }));
		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value: "72" },
		});
		const file = new File(["image"], "progress.jpg", { type: "image/jpeg" });
		fireEvent.change(screen.getByLabelText("Progress photo (optional)"), {
			target: { files: [file] },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save weight" }));

		await waitFor(() => {
			expect(mocks.uploadPhoto).toHaveBeenCalledWith(
				expect.objectContaining({ file, weightEntryId: "entry-new" }),
			);
		});
		expect(mocks.toastError).toHaveBeenCalledWith(
			expect.stringContaining("Weight saved"),
			expect.objectContaining({
				action: expect.objectContaining({ label: "Retry" }),
			}),
		);
	});

	it("opens with the W shortcut", async () => {
		mocks.entries = [];
		render(<QuickAddWeight />);

		fireEvent.keyDown(window, { key: "w" });

		expect(await screen.findByRole("dialog")).toBeInTheDocument();
	});
});

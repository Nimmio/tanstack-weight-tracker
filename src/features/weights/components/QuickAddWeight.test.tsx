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

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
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

	it("opens with the W shortcut", async () => {
		mocks.entries = [];
		render(<QuickAddWeight />);

		fireEvent.keyDown(window, { key: "w" });

		expect(await screen.findByRole("dialog")).toBeInTheDocument();
	});
});

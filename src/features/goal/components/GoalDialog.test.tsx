import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GoalDialog } from "./GoalDialog";

const mocks = vi.hoisted(() => ({
	goal: null as null | {
		id: string;
		targetWeightKg: number;
		startWeightKg: number | null;
		targetDate: string | null;
		createdAt: string;
		updatedAt: string;
	},
	upsert: vi.fn(),
}));

vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => "KG",
}));

vi.mock("../queries", () => ({
	useGoal: () => ({ data: mocks.goal }),
	useUpsertGoal: () => ({ mutateAsync: mocks.upsert, isPending: false }),
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));

describe("GoalDialog", () => {
	it("prompts for a goal and saves it", async () => {
		mocks.goal = null;
		mocks.upsert.mockResolvedValue({});
		render(<GoalDialog />);

		fireEvent.click(screen.getByRole("button", { name: "Set goal" }));
		expect(
			await screen.findByText("Choose a target weight to track your progress."),
		).toBeInTheDocument();

		fireEvent.change(screen.getByLabelText("Target weight (kg)"), {
			target: { value: "70" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save goal" }));

		await waitFor(() => {
			expect(mocks.upsert).toHaveBeenCalledWith({
				targetWeightKg: 70,
				startWeightKg: null,
				targetDate: null,
			});
		});
	});

	it("labels the trigger for an existing goal", () => {
		mocks.goal = {
			id: "goal-1",
			targetWeightKg: 70,
			startWeightKg: null,
			targetDate: null,
			createdAt: "2026-01-01T00:00:00.000Z",
			updatedAt: "2026-01-01T00:00:00.000Z",
		};
		render(<GoalDialog />);

		expect(
			screen.getByRole("button", { name: "Edit goal" }),
		).toBeInTheDocument();
	});
});

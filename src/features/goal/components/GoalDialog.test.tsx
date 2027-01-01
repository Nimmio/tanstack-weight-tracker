import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GoalDialog } from "./GoalDialog";

const mocks = vi.hoisted(() => ({
	goal: null as null | {
		id: string;
		targetWeightKg: number;
		startWeightKg: number | null;
		targetDate: string | null;
		type: "CUT" | "BULK" | "MAINTAIN";
		status: "ACTIVE" | "DONE";
		bandKg: number | null;
		endedAt: string | null;
		createdAt: string;
		updatedAt: string;
	},
	goals: [] as Array<Record<string, unknown>>,
	weights: [] as Array<{ weightKg: number }>,
	upsert: vi.fn(),
	startNew: vi.fn(),
	onOpenChange: vi.fn(),
}));

vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => "KG",
}));

vi.mock("#/features/weights/queries", () => ({
	useWeights: () => ({ data: mocks.weights }),
}));

vi.mock("../queries", () => ({
	useGoal: () => ({ data: mocks.goal }),
	useGoals: () => ({ data: mocks.goals }),
	useUpsertGoal: () => ({ mutateAsync: mocks.upsert, isPending: false }),
	useStartNewGoal: () => ({ mutateAsync: mocks.startNew, isPending: false }),
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));

describe("GoalDialog", () => {
	beforeEach(() => {
		mocks.goals = [];
		mocks.weights = [];
		mocks.upsert.mockReset();
		mocks.startNew.mockReset();
		mocks.onOpenChange.mockReset();
	});

	it("prompts for a goal and saves it", async () => {
		mocks.goal = null;
		mocks.upsert.mockResolvedValue({});
		render(<GoalDialog open onOpenChange={mocks.onOpenChange} />);

		expect(
			screen.getByText("Choose a target weight to track your progress."),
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
				type: "CUT",
				bandKg: null,
			});
		});
		expect(mocks.onOpenChange).toHaveBeenCalledWith(false);
	});

	it("uses the edit copy for an existing goal", () => {
		mocks.goal = {
			id: "goal-1",
			targetWeightKg: 70,
			startWeightKg: null,
			targetDate: null,
			type: "CUT",
			status: "ACTIVE",
			bandKg: null,
			endedAt: null,
			createdAt: "2026-01-01T00:00:00.000Z",
			updatedAt: "2026-01-01T00:00:00.000Z",
		};
		render(<GoalDialog open onOpenChange={mocks.onOpenChange} />);

		expect(
			screen.getByRole("heading", { name: "Edit goal" }),
		).toBeInTheDocument();
	});

	it("prefills a new phase with the current weight, not the oldest entry", () => {
		mocks.weights = [{ weightKg: 74.5 }, { weightKg: 90 }];
		render(<GoalDialog open startNew onOpenChange={mocks.onOpenChange} />);

		expect(screen.getByLabelText("Start weight (kg, optional)")).toHaveValue(
			"74.5",
		);
	});

	it("prefills a first goal with the oldest weight", () => {
		mocks.weights = [{ weightKg: 74.5 }, { weightKg: 90 }];
		render(<GoalDialog open onOpenChange={mocks.onOpenChange} />);

		expect(screen.getByLabelText("Start weight (kg, optional)")).toHaveValue(
			"90",
		);
	});

	it("shows goal history and supports starting a new phase", async () => {
		mocks.goal = {
			id: "goal-active",
			targetWeightKg: 75,
			startWeightKg: 80,
			targetDate: null,
			type: "MAINTAIN",
			status: "ACTIVE",
			bandKg: 1,
			endedAt: null,
			createdAt: "2026-02-01T00:00:00.000Z",
			updatedAt: "2026-02-01T00:00:00.000Z",
		};
		mocks.goals = [
			mocks.goal,
			{
				...mocks.goal,
				id: "goal-done",
				status: "DONE",
				type: "CUT",
				bandKg: null,
				endedAt: "2026-01-31T12:00:00.000Z",
				createdAt: "2026-01-01T00:00:00.000Z",
			},
		];
		mocks.startNew.mockResolvedValue({});
		render(<GoalDialog open startNew onOpenChange={mocks.onOpenChange} />);

		expect(
			screen.getByRole("heading", { name: "Start a new goal" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { level: 2, name: "Goal history" }),
		).toBeInTheDocument();
		expect(screen.getAllByText("Maintain").length).toBeGreaterThan(1);
		expect(screen.getByText("75.0 kg ± 1.0 kg")).toBeInTheDocument();

		fireEvent.change(screen.getByLabelText("Target weight (kg)"), {
			target: { value: "72" },
		});
		fireEvent.click(
			screen.getByRole("button", { name: "Complete and start new" }),
		);

		await waitFor(() => {
			expect(mocks.startNew).toHaveBeenCalledWith({
				targetWeightKg: 72,
				startWeightKg: null,
				targetDate: null,
				type: "CUT",
				bandKg: null,
			});
		});
	});

	it("starts a new phase from the edit dialog and reopens in edit mode", async () => {
		mocks.goal = {
			id: "goal-1",
			targetWeightKg: 70,
			startWeightKg: 90,
			targetDate: "2027-06-01",
			type: "CUT",
			status: "ACTIVE",
			bandKg: null,
			endedAt: null,
			createdAt: "2026-01-01T00:00:00.000Z",
			updatedAt: "2026-01-01T00:00:00.000Z",
		};
		mocks.weights = [{ weightKg: 74.5 }, { weightKg: 90 }];
		mocks.startNew.mockResolvedValue({});
		const { rerender } = render(
			<GoalDialog open onOpenChange={mocks.onOpenChange} />,
		);
		expect(screen.getByLabelText("Target weight (kg)")).toHaveValue("70");

		fireEvent.click(screen.getByRole("button", { name: "Start a new phase" }));

		expect(
			screen.getByRole("heading", { name: "Start a new goal" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Start a new phase" }),
		).not.toBeInTheDocument();
		expect(screen.getByLabelText("Target weight (kg)")).toHaveValue("");
		fireEvent.change(screen.getByLabelText("Target weight (kg)"), {
			target: { value: "72" },
		});
		fireEvent.click(
			screen.getByRole("button", { name: "Complete and start new" }),
		);

		await waitFor(() => expect(mocks.onOpenChange).toHaveBeenCalledWith(false));
		expect(mocks.startNew).toHaveBeenCalledWith({
			targetWeightKg: 72,
			startWeightKg: 74.5,
			targetDate: null,
			type: "CUT",
			bandKg: null,
		});
		expect(mocks.upsert).not.toHaveBeenCalled();

		rerender(<GoalDialog open={false} onOpenChange={mocks.onOpenChange} />);
		rerender(<GoalDialog open onOpenChange={mocks.onOpenChange} />);
		expect(
			screen.getByRole("heading", { name: "Edit goal" }),
		).toBeInTheDocument();
		expect(screen.getByLabelText("Target weight (kg)")).toHaveValue("70");
	});

	it("updates an existing goal in place when editing", async () => {
		mocks.goal = {
			id: "goal-1",
			targetWeightKg: 70,
			startWeightKg: 90,
			targetDate: null,
			type: "CUT",
			status: "ACTIVE",
			bandKg: null,
			endedAt: null,
			createdAt: "2026-01-01T00:00:00.000Z",
			updatedAt: "2026-01-01T00:00:00.000Z",
		};
		mocks.upsert.mockResolvedValue({});
		render(<GoalDialog open onOpenChange={mocks.onOpenChange} />);

		fireEvent.change(screen.getByLabelText("Target weight (kg)"), {
			target: { value: "71" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save goal" }));

		await waitFor(() =>
			expect(mocks.upsert).toHaveBeenCalledWith(
				expect.objectContaining({ targetWeightKg: 71, startWeightKg: 90 }),
			),
		);
		expect(mocks.startNew).not.toHaveBeenCalled();
	});

	it("shows history dates in the user's local calendar", () => {
		const originalTimeZone = process.env.TZ;
		process.env.TZ = "Europe/Berlin";
		try {
			mocks.goal = null;
			mocks.goals = [
				{
					id: "goal-done",
					targetWeightKg: 75,
					startWeightKg: 80,
					targetDate: null,
					type: "CUT",
					status: "DONE",
					bandKg: null,
					createdAt: "2026-06-01T22:30:00.000Z",
					endedAt: "2026-06-30T22:30:00.000Z",
					updatedAt: "2026-06-30T22:30:00.000Z",
				},
			];
			render(<GoalDialog open onOpenChange={mocks.onOpenChange} />);

			expect(screen.getByText(/Jun 2, 2026.*Jul 1, 2026/)).toBeInTheDocument();
		} finally {
			if (originalTimeZone === undefined) {
				delete process.env.TZ;
			} else {
				process.env.TZ = originalTimeZone;
			}
		}
	});
});

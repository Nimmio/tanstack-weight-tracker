import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Dashboard } from "./Dashboard";

const mocks = vi.hoisted(() => ({
	weights: {
		isLoading: false,
		data: [] as Array<Record<string, unknown>>,
	},
	goal: { isLoading: false, data: null as Record<string, unknown> | null },
	photos: {
		isLoading: false,
		data: [] as Array<Record<string, unknown>>,
	},
	upsert: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
	Link: ({
		children,
		to,
		className,
	}: {
		children: React.ReactNode;
		to: string;
		className?: string;
	}) => (
		<a href={to} className={className}>
			{children}
		</a>
	),
}));

vi.mock("#/features/weights/queries", () => ({
	useWeights: () => mocks.weights,
}));
vi.mock("#/features/goal/queries", () => ({
	useGoal: () => mocks.goal,
	useGoals: () => ({ data: [] }),
	useStartNewGoal: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
	}),
	useUpsertGoal: () => ({
		mutateAsync: mocks.upsert,
		isPending: false,
	}),
}));
vi.mock("#/features/photos/queries", () => ({
	usePhotos: () => mocks.photos,
}));
vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => "KG",
	useSettings: () => ({ data: { weightUnit: "KG", heightCm: null } }),
}));
vi.mock("#/features/goal/components/GoalDialog", () => ({
	GoalDialog: () => null,
}));
vi.mock("#/features/weights/components/AddWeightButton", () => ({
	AddWeightButton: () => <button type="button">Add weight</button>,
}));
vi.mock("#/features/progress/components/StatsCards", () => ({
	StatsCards: ({
		onMaintainWeight,
	}: {
		onMaintainWeight: (weightKg: number) => void;
	}) => (
		<div>
			Stats cards
			<button type="button" onClick={() => onMaintainWeight(72)}>
				Maintain weight
			</button>
		</div>
	),
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("#/features/progress/components/WelcomeCard", () => ({
	WelcomeCard: () => <div>Welcome card</div>,
}));
vi.mock("#/features/chart/components/WeightChart", () => ({
	WeightChart: () => <div>Weight chart</div>,
}));
vi.mock("#/features/chart/components/PhotoDayDialog", () => ({
	PhotoDayDialog: () => null,
}));
vi.mock("#/features/weights/components/WeightTable", () => ({
	WeightTable: () => <div>Weight table</div>,
}));

const entry = {
	id: "entry-1",
	date: "2026-01-01",
	weightKg: 72,
	note: null,
	createdAt: "2026-01-01T00:00:00.000Z",
	updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("Dashboard", () => {
	it("shows skeletons while loading", () => {
		mocks.weights = { isLoading: true, data: [] };
		mocks.goal = { isLoading: true, data: null };
		mocks.photos = { isLoading: true, data: [] };

		const { container } = render(<Dashboard />);

		expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBe(6);
	});

	it("shows empty states without data", () => {
		mocks.weights = { isLoading: false, data: [] };
		mocks.goal = { isLoading: false, data: null };
		mocks.photos = { isLoading: false, data: [] };

		render(<Dashboard />);

		expect(screen.getByText("No entries yet")).toBeInTheDocument();
		expect(
			screen.getByText(
				"Set a target weight to see remaining weight and completion.",
			),
		).toBeInTheDocument();
	});

	it("renders stats, chart, entries, and recent photos", () => {
		mocks.weights = { isLoading: false, data: [entry] };
		mocks.goal = {
			isLoading: false,
			data: {
				id: "goal-1",
				targetWeightKg: 70,
				startWeightKg: 80,
				targetDate: null,
				createdAt: "2026-01-01T00:00:00.000Z",
				updatedAt: "2026-01-01T00:00:00.000Z",
			},
		};
		mocks.photos = {
			isLoading: false,
			data: [
				{
					id: "photo-1",
					s3Key: "users/user-a/photos/p.jpg",
					takenOn: "2026-01-01",
					weightEntryId: null,
					contentType: "image/jpeg",
					sizeBytes: 100,
					createdAt: "2026-01-01T00:00:00.000Z",
					url: "https://signed.example/p",
				},
			],
		};

		render(<Dashboard />);

		expect(screen.getByText("Stats cards")).toBeInTheDocument();
		expect(screen.getByText("Weight chart")).toBeInTheDocument();
		expect(screen.getByText("Weight table")).toBeInTheDocument();
		expect(screen.getByText("Recent photos")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute(
			"href",
			"/photos",
		);
	});

	it("updates the goal target to the current weight for maintenance", async () => {
		mocks.weights = { isLoading: false, data: [entry] };
		mocks.goal = {
			isLoading: false,
			data: {
				id: "goal-1",
				targetWeightKg: 70,
				startWeightKg: 80,
				targetDate: null,
				createdAt: "2026-01-01T00:00:00.000Z",
				updatedAt: "2026-01-01T00:00:00.000Z",
			},
		};
		mocks.photos = { isLoading: false, data: [] };
		mocks.upsert.mockResolvedValue({});

		render(<Dashboard />);
		fireEvent.click(screen.getByRole("button", { name: "Maintain weight" }));

		await waitFor(() => {
			expect(mocks.upsert).toHaveBeenCalledWith({
				targetWeightKg: 72,
				startWeightKg: 80,
				targetDate: null,
			});
		});
	});
});

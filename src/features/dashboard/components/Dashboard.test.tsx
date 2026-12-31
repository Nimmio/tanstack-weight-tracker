import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Dashboard } from "./Dashboard";

type QueryMock = {
	isLoading: boolean;
	isError: boolean;
	isFetching: boolean;
	data: Array<Record<string, unknown>>;
	refetch: ReturnType<typeof vi.fn>;
};

type GoalMock = {
	isLoading: boolean;
	isError: boolean;
	isFetching: boolean;
	data: Record<string, unknown> | null;
	refetch: ReturnType<typeof vi.fn>;
};

const mocks = vi.hoisted(() => ({
	weights: {
		isLoading: false,
		isError: false,
		isFetching: false,
		data: [] as Array<Record<string, unknown>>,
		refetch: vi.fn(),
	} as QueryMock,
	goal: {
		isLoading: false,
		isError: false,
		isFetching: false,
		data: null as Record<string, unknown> | null,
		refetch: vi.fn(),
	} as GoalMock,
	goals: {
		isLoading: false,
		isError: false,
		isFetching: false,
		data: [] as Array<Record<string, unknown>>,
		refetch: vi.fn(),
	} as QueryMock,
	settings: {
		isLoading: false,
		isError: false,
		isFetching: false,
		data: [] as Array<Record<string, unknown>>,
		refetch: vi.fn(),
	} as QueryMock,
	photos: {
		isLoading: false,
		isError: false,
		isFetching: false,
		data: [] as Array<Record<string, unknown>>,
		refetch: vi.fn(),
	} as QueryMock,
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
	useGoals: () => mocks.goals,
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
	useSettings: () => ({
		...mocks.settings,
		data: { weightUnit: "KG", heightCm: null },
	}),
}));
vi.mock("#/features/goal/components/GoalDialog", () => ({
	GoalDialog: () => null,
}));
vi.mock("#/features/photos/components/AddPhotoDialog", () => ({
	AddPhotoDialog: () => null,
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

const goal = {
	id: "goal-1",
	targetWeightKg: 70,
	startWeightKg: 80,
	targetDate: null,
	createdAt: "2026-01-01T00:00:00.000Z",
	updatedAt: "2026-01-01T00:00:00.000Z",
};

const emptyQuery = (): QueryMock => ({
	isLoading: false,
	isError: false,
	isFetching: false,
	data: [],
	refetch: vi.fn(),
});

describe("Dashboard", () => {
	beforeEach(() => {
		mocks.weights = emptyQuery();
		mocks.goal = {
			isLoading: false,
			isError: false,
			isFetching: false,
			data: null,
			refetch: vi.fn(),
		};
		mocks.goals = emptyQuery();
		mocks.settings = emptyQuery();
		mocks.photos = emptyQuery();
		mocks.upsert.mockReset();
	});

	it("shows a layout skeleton while the core queries load", () => {
		mocks.weights = { ...emptyQuery(), isLoading: true };
		mocks.goal = {
			...mocks.goal,
			isLoading: true,
		};
		mocks.photos = { ...emptyQuery(), isLoading: true };

		const { container } = render(<Dashboard />);

		expect(
			container.querySelectorAll('[data-slot="skeleton"]').length,
		).toBeGreaterThanOrEqual(9);
		expect(screen.queryByText("Welcome card")).not.toBeInTheDocument();
	});

	it("shows the welcome card without a duplicate empty entries card", () => {
		mocks.weights = emptyQuery();
		mocks.goal = {
			isLoading: false,
			isError: false,
			isFetching: false,
			data: null,
			refetch: vi.fn(),
		};
		mocks.photos = emptyQuery();

		render(<Dashboard />);

		expect(screen.getByText("Welcome card")).toBeInTheDocument();
		expect(screen.queryByText("No entries yet")).not.toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Set goal" }),
		).toBeInTheDocument();
	});

	it("renders stats, chart, entries, and recent photos", async () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.goal = {
			isLoading: false,
			isError: false,
			isFetching: false,
			data: goal,
			refetch: vi.fn(),
		};
		mocks.photos = {
			...emptyQuery(),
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
		expect(await screen.findByText("Weight chart")).toBeInTheDocument();
		expect(screen.getByText("Weight table")).toBeInTheDocument();
		expect(screen.getByText("Recent photos")).toBeInTheDocument();
		const viewAllLinks = screen.getAllByRole("link", { name: "View all" });
		expect(
			viewAllLinks.some((link) => link.getAttribute("href") === "/photos"),
		).toBe(true);
		expect(
			viewAllLinks.some((link) => link.getAttribute("href") === "/history"),
		).toBe(true);
	});

	it("renders the weight history link in recent entries", async () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.photos = emptyQuery();

		render(<Dashboard />);

		expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute(
			"href",
			"/history",
		);
		expect(await screen.findByText("Weight chart")).toBeInTheDocument();
	});

	it("keeps the dashboard visible when photos fail and shows an inline error", async () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.photos = { ...emptyQuery(), isError: true };

		render(<Dashboard />);

		expect(screen.getByText("Stats cards")).toBeInTheDocument();
		expect(await screen.findByText("Weight chart")).toBeInTheDocument();
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Couldn't load your data.",
		);

		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		expect(mocks.photos.refetch).toHaveBeenCalledOnce();
	});

	it("shows the blocking error with a disabled retry while refetching", () => {
		mocks.weights = {
			...emptyQuery(),
			isError: true,
			isFetching: true,
		};

		render(<Dashboard />);

		expect(screen.getByRole("alert")).toHaveTextContent(
			"Couldn't load your data.",
		);
		expect(screen.getByRole("button", { name: "Retry" })).toBeDisabled();
	});

	it("handles goals and settings errors without blocking the dashboard", async () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.goals = { ...emptyQuery(), isError: true };
		mocks.settings = {
			...emptyQuery(),
			isError: true,
			isFetching: true,
		};

		render(<Dashboard />);

		expect(screen.getByText("Stats cards")).toBeInTheDocument();
		expect(await screen.findByText("Weight chart")).toBeInTheDocument();
		expect(screen.getByRole("alert")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Retry" })).toBeDisabled();

		fireEvent.click(screen.getByRole("button", { name: "Maintain weight" }));
		expect(mocks.goals.refetch).not.toHaveBeenCalled();
	});

	it("updates the goal target to the current weight for maintenance", async () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.goal = {
			isLoading: false,
			isError: false,
			isFetching: false,
			data: goal,
			refetch: vi.fn(),
		};
		mocks.photos = emptyQuery();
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

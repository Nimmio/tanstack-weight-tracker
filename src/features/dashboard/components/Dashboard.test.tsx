import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Dashboard } from "./Dashboard";

type QueryMock = {
	isLoading: boolean;
	isError: boolean;
	isFetching: boolean;
	data: Array<Record<string, unknown>> | undefined;
	refetch: ReturnType<typeof vi.fn>;
};

type RecentPhotosMock = Omit<QueryMock, "data"> & {
	data:
		| { items: Array<Record<string, unknown>>; nextCursor: string | null }
		| undefined;
};

type GoalMock = {
	isLoading: boolean;
	isError: boolean;
	isFetching: boolean;
	data: Record<string, unknown> | null | undefined;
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
	photoDays: {
		isLoading: false,
		isError: false,
		isFetching: false,
		data: [] as Array<Record<string, unknown>> | undefined,
		refetch: vi.fn(),
	} as QueryMock,
	recentPhotos: {
		isLoading: false,
		isError: false,
		isFetching: false,
		data: undefined,
		refetch: vi.fn(),
	} as RecentPhotosMock,
	sections: {} as Record<string, boolean>,
	upsert: vi.fn(),
	startNew: vi.fn(),
	openAddPhotoDialog: vi.fn(),
	session: {
		data: { user: { id: "user-1", name: "Test User" } },
	} as {
		data: { user: { id: string; name: string } } | null;
		error?: Error;
		refetch?: () => void;
	},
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
		mutateAsync: mocks.startNew,
		isPending: false,
	}),
	useUpsertGoal: () => ({
		mutateAsync: mocks.upsert,
		isPending: false,
	}),
}));
vi.mock("#/features/photos/day-queries", () => ({
	usePhotoDays: () => mocks.photoDays,
}));
vi.mock("../hooks/useRecentPhotos", () => ({
	useRecentPhotos: () => mocks.recentPhotos,
}));
vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => "KG",
	useSettings: () => ({
		...mocks.settings,
		data: { weightUnit: "KG", heightCm: 175, ...mocks.sections },
	}),
}));
vi.mock("#/features/goal/components/GoalDialog", () => ({
	GoalDialog: () => null,
}));
vi.mock("#/components/AddMenu", () => ({
	openAddPhotoDialog: mocks.openAddPhotoDialog,
}));
vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => mocks.session,
	},
}));
vi.mock("#/features/weights/components/AddWeightButton", () => ({
	AddWeightButton: () => <button type="button">Add weight</button>,
}));
vi.mock("#/features/progress/components/HeroCard", () => ({
	HeroCard: ({
		goalStatus,
		onMaintainWeight,
	}: {
		goalStatus: string;
		onMaintainWeight: (weightKg: number) => void;
	}) => (
		<div>
			<span>Hero card</span>
			<span>Goal status: {goalStatus}</span>
			<button type="button" onClick={() => onMaintainWeight(72)}>
				Maintain weight
			</button>
		</div>
	),
}));
vi.mock("#/features/progress/components/SecondaryStats", () => ({
	SecondaryStats: ({
		heightCm,
		showStreak,
	}: {
		heightCm: number | null;
		showStreak: boolean;
	}) => (
		<div>
			<span>Secondary stats</span>
			{heightCm === null ? null : <span>BMI height</span>}
			{showStreak ? <span>Streak</span> : null}
		</div>
	),
}));

vi.mock("#/features/summary/components/WeekSummaryCard", () => ({
	WeekSummaryCard: () => <div>Week summary</div>,
}));
vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("#/features/progress/components/WelcomeCard", () => ({
	WelcomeCard: () => <div>Welcome card</div>,
}));
vi.mock("#/features/chart/components/WeightChart", () => ({
	WeightChart: ({
		photoDays,
		onPhotoDayClick,
	}: {
		photoDays: Array<{ date: string }>;
		onPhotoDayClick: (date: string) => void;
	}) => (
		<div>
			<div>Weight chart</div>
			{photoDays.map((day) => (
				<button
					key={day.date}
					type="button"
					onClick={() => onPhotoDayClick(day.date)}
				>
					Marker {day.date}
				</button>
			))}
		</div>
	),
}));
vi.mock("#/features/chart/components/PhotoDayDialog", () => ({
	PhotoDayDialog: ({ date }: { date: string | null }) =>
		date ? <div role="dialog">Photo day {date}</div> : null,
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

const recentPhotosQuery = (
	items: Array<Record<string, unknown>> = [],
): RecentPhotosMock => ({
	...emptyQuery(),
	data: { items, nextCursor: null },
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
		mocks.sections = {};
		mocks.photoDays = emptyQuery();
		mocks.recentPhotos = recentPhotosQuery();
		mocks.upsert.mockReset();
		mocks.openAddPhotoDialog.mockReset();
		mocks.session = { data: { user: { id: "user-1", name: "Test User" } } };
	});

	it("shows BMI, streak, and the week summary by default", () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		render(<Dashboard />);

		expect(screen.getByText("BMI height")).toBeInTheDocument();
		expect(screen.getByText("Streak")).toBeInTheDocument();
		expect(screen.getByText("Week summary")).toBeInTheDocument();
	});

	it("leaves out sections the user has hidden", () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.sections = {
			showBmi: false,
			showStreak: false,
			showWeekSummary: false,
		};
		render(<Dashboard />);

		expect(screen.getByText("Hero card")).toBeInTheDocument();
		expect(screen.queryByText("BMI height")).not.toBeInTheDocument();
		expect(screen.queryByText(/Add your height/)).not.toBeInTheDocument();
		expect(screen.queryByText("Streak")).not.toBeInTheDocument();
		expect(screen.queryByText("Week summary")).not.toBeInTheDocument();
	});

	it("suggests email reminders only when the server can send email", () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		const { rerender } = render(<Dashboard emailConfigured />);
		expect(screen.getByText(/email reminders/)).toBeInTheDocument();

		rerender(<Dashboard emailConfigured={false} />);
		expect(screen.getByText("Next steps")).toBeInTheDocument();
		expect(screen.queryByText(/email reminders/)).not.toBeInTheDocument();
	});

	it("shows a layout skeleton while the core queries load", () => {
		mocks.weights = { ...emptyQuery(), isLoading: true, data: undefined };
		mocks.goal = {
			...mocks.goal,
			isLoading: true,
		};
		mocks.recentPhotos = {
			...emptyQuery(),
			isLoading: true,
			data: undefined,
		};

		const { container } = render(<Dashboard />);

		expect(
			container.querySelectorAll('[data-slot="skeleton"]').length,
		).toBeGreaterThanOrEqual(8);
		expect(screen.queryByText("Welcome card")).not.toBeInTheDocument();
	});

	it("shows the skeleton, not the welcome card, while the session is unknown", () => {
		// A disabled query has no data but does not report `isLoading`.
		mocks.weights = { ...emptyQuery(), data: undefined };

		const { container } = render(<Dashboard />);

		expect(
			container.querySelector('[data-slot="skeleton"]'),
		).toBeInTheDocument();
		expect(screen.queryByText("Welcome card")).not.toBeInTheDocument();
	});

	it("offers a retry when the session cannot be loaded", () => {
		const refetch = vi.fn();
		mocks.weights = { ...emptyQuery(), data: undefined };
		mocks.session = { data: null, error: new Error("offline"), refetch };

		render(<Dashboard />);
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));

		expect(refetch).toHaveBeenCalledOnce();
	});

	it("passes the goal query state to the stats", () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.goal = { ...mocks.goal, isError: true, data: undefined };

		render(<Dashboard />);

		expect(screen.getByText("Goal status: error")).toBeInTheDocument();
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
		mocks.recentPhotos = recentPhotosQuery([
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
		]);

		render(<Dashboard />);

		expect(screen.getByText("Hero card")).toBeInTheDocument();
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

	it("puts the chart right after the hero card and before the other stats", async () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };

		render(<Dashboard />);

		const chart = await screen.findByText("Weight chart");
		const follows = Node.DOCUMENT_POSITION_FOLLOWING;
		expect(
			screen.getByText("Hero card").compareDocumentPosition(chart) & follows,
		).toBeTruthy();
		expect(
			chart.compareDocumentPosition(screen.getByText("Secondary stats")) &
				follows,
		).toBeTruthy();
	});

	it("renders the weight history link in recent entries", async () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };

		render(<Dashboard />);

		expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute(
			"href",
			"/history",
		);
		expect(await screen.findByText("Weight chart")).toBeInTheDocument();
	});

	it("keeps the dashboard visible when photos fail and shows an inline error", async () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.recentPhotos = {
			...emptyQuery(),
			isError: true,
			data: undefined,
		};

		render(<Dashboard />);

		expect(screen.getByText("Hero card")).toBeInTheDocument();
		expect(await screen.findByText("Weight chart")).toBeInTheDocument();
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Couldn't load your data.",
		);

		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		expect(mocks.recentPhotos.refetch).toHaveBeenCalledOnce();
	});

	it("shows the blocking error with a disabled retry while refetching", () => {
		mocks.weights = {
			...emptyQuery(),
			isError: true,
			isFetching: true,
			data: undefined,
		};

		render(<Dashboard />);

		expect(screen.getByRole("alert")).toHaveTextContent(
			"Couldn't load your data.",
		);
		expect(screen.getByRole("button", { name: "Retry" })).toBeDisabled();
		expect(screen.queryByText("Hero card")).not.toBeInTheDocument();
	});

	it("keeps loaded entries visible when a background refresh fails", async () => {
		mocks.weights = { ...emptyQuery(), isError: true, data: [entry] };

		render(<Dashboard />);

		expect(screen.getByText("Hero card")).toBeInTheDocument();
		expect(await screen.findByText("Weight chart")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		expect(mocks.weights.refetch).toHaveBeenCalledOnce();
	});

	it("renders the chart with an inline retry when the photo days fail", async () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.photoDays = { ...emptyQuery(), isError: true, data: undefined };

		render(<Dashboard />);

		expect(await screen.findByText("Weight chart")).toBeInTheDocument();
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Couldn't load the photo days.",
		);
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		expect(mocks.photoDays.refetch).toHaveBeenCalledOnce();
	});

	it("opens the day dialog from a chart marker", async () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.photoDays = {
			...emptyQuery(),
			data: [{ date: "2026-01-01", count: 1, firstPhotoId: "photo-1" }],
		};

		render(<Dashboard />);
		fireEvent.click(
			await screen.findByRole("button", { name: "Marker 2026-01-01" }),
		);

		expect(screen.getByRole("dialog")).toHaveTextContent(
			"Photo day 2026-01-01",
		);
	});

	it("shows strip thumbnails, falls back to originals, and opens the day", () => {
		mocks.recentPhotos = recentPhotosQuery([
			{
				id: "photo-1",
				takenOn: "2026-01-02",
				url: "https://signed.example/original-1",
				thumbUrl: "https://signed.example/thumb-1",
			},
			{
				id: "photo-2",
				takenOn: "2026-01-01",
				url: "https://signed.example/original-2",
			},
		]);

		render(<Dashboard />);

		const first = screen.getByRole("img", {
			name: "Progress on January 2, 2026",
		});
		expect(first).toHaveAttribute("src", "https://signed.example/thumb-1");
		expect(
			screen.getByRole("img", { name: "Progress on January 1, 2026" }),
		).toHaveAttribute("src", "https://signed.example/original-2");

		fireEvent.click(first);
		expect(screen.getByRole("dialog")).toHaveTextContent(
			"Photo day 2026-01-02",
		);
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

		expect(screen.getByText("Hero card")).toBeInTheDocument();
		expect(await screen.findByText("Weight chart")).toBeInTheDocument();
		expect(screen.getByRole("alert")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Retry" })).toBeDisabled();

		fireEvent.click(screen.getByRole("button", { name: "Maintain weight" }));
		expect(mocks.goals.refetch).not.toHaveBeenCalled();
	});

	it("keeps the welcome card usable when only the goal query fails", () => {
		mocks.weights = emptyQuery();
		mocks.goal = {
			isLoading: false,
			isError: true,
			isFetching: false,
			data: undefined,
			refetch: vi.fn(),
		};

		render(<Dashboard />);

		expect(screen.getByText("Welcome card")).toBeInTheDocument();
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Couldn't load your data.",
		);

		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		expect(mocks.goal.refetch).toHaveBeenCalledOnce();
		expect(mocks.goals.refetch).toHaveBeenCalledOnce();
	});

	it("provides an h1 and h2 section headings", async () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };

		render(<Dashboard />);

		expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { level: 2, name: "Progress" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { level: 2, name: "Weight trend" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { level: 2, name: "Recent entries" }),
		).toBeInTheDocument();
		expect(await screen.findByText("Weight chart")).toBeInTheDocument();
	});

	it("greets with a short full name including a title and falls back to the first token", () => {
		mocks.session = { data: { user: { id: "user-1", name: "Dr. Anna" } } };

		const first = render(<Dashboard />);
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
			"Hi Dr. Anna",
		);
		first.unmount();

		mocks.session = {
			data: {
				user: { id: "user-1", name: "Dr. Anna Katharina Müller-Lüdenscheidt" },
			},
		};
		render(<Dashboard />);
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
			"Hi Dr.",
		);
	});

	it("opens the shared add-photo action from recent photos", () => {
		mocks.recentPhotos = recentPhotosQuery([
			{
				id: "photo-1",
				takenOn: "2026-01-01",
				url: "https://signed.example/p",
			},
		]);

		render(<Dashboard />);
		fireEvent.click(screen.getByRole("button", { name: "Add more photos" }));

		expect(mocks.openAddPhotoDialog).toHaveBeenCalledOnce();
		expect(mocks.openAddPhotoDialog.mock.calls[0]?.[0]).toBeInstanceOf(
			HTMLButtonElement,
		);
	});

	it("hides next steps and disables the goal action while the goal query loads", () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.goal = {
			isLoading: true,
			isError: false,
			isFetching: true,
			data: undefined,
			refetch: vi.fn(),
		};

		render(<Dashboard />);

		expect(screen.queryByText("Next steps")).not.toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: /goal$/i }),
		).not.toBeInTheDocument();
	});

	it("hides next steps when the goal query fails", () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.goal = {
			isLoading: false,
			isError: true,
			isFetching: false,
			data: undefined,
			refetch: vi.fn(),
		};

		render(<Dashboard />);

		expect(screen.queryByText("Next steps")).not.toBeInTheDocument();
		// Opening an empty goal form here could overwrite the existing goal.
		expect(
			screen.queryByRole("button", { name: /goal$/i }),
		).not.toBeInTheDocument();
	});

	it("shows next steps once the goal query resolves without a goal", () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };

		render(<Dashboard />);

		expect(screen.getByText("Next steps")).toBeInTheDocument();
	});

	it.each([
		["without a goal", null],
		["with a goal", goal],
	])("leaves the goal button to the hero card %s", (_, data) => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.goal = { ...mocks.goal, data };

		render(<Dashboard />);

		expect(
			screen.queryByRole("button", { name: /goal$/i }),
		).not.toBeInTheDocument();
	});

	it("keeps one goal button in the header while there is no weight", () => {
		mocks.goal = { ...mocks.goal, data: goal };

		render(<Dashboard />);

		expect(screen.getAllByRole("button", { name: "Edit goal" })).toHaveLength(
			1,
		);
	});

	it("starts a maintenance phase instead of overwriting the goal", async () => {
		mocks.weights = { ...emptyQuery(), data: [entry] };
		mocks.goal = {
			isLoading: false,
			isError: false,
			isFetching: false,
			data: goal,
			refetch: vi.fn(),
		};
		mocks.startNew.mockResolvedValue({});

		render(<Dashboard />);
		fireEvent.click(screen.getByRole("button", { name: "Maintain weight" }));

		await waitFor(() => {
			expect(mocks.startNew).toHaveBeenCalledWith({
				targetWeightKg: 72,
				startWeightKg: 72,
				targetDate: null,
				type: "MAINTAIN",
				bandKg: null,
			});
		});
		expect(mocks.upsert).not.toHaveBeenCalled();
	});
});

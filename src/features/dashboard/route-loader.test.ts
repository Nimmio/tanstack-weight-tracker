import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "#/routes/_authed/index";

const mocks = vi.hoisted(() => ({
	listWeights: vi.fn(),
	getGoal: vi.fn(),
	listPhotos: vi.fn(),
	listPhotosPage: vi.fn(),
	listPhotoDays: vi.fn(),
}));

vi.mock("#/features/dashboard/components/Dashboard", () => ({
	Dashboard: () => null,
}));
vi.mock("#/lib/auth-client", () => ({ authClient: { useSession: vi.fn() } }));
vi.mock("#/features/weights/server/weights", () => ({
	listWeights: mocks.listWeights,
}));
vi.mock("#/features/goal/server/goal", () => ({ getGoal: mocks.getGoal }));
vi.mock("#/features/photos/server/photos", () => ({
	listPhotos: mocks.listPhotos,
	listPhotosPage: mocks.listPhotosPage,
	listPhotoDays: mocks.listPhotoDays,
}));

/** Runs the dashboard route loader with a fresh query client. */
async function runLoader(): Promise<QueryClient> {
	const queryClient = new QueryClient();
	const loader = Route.options.loader as unknown as (input: {
		context: { queryClient: QueryClient; user: { id: string } };
	}) => Promise<void>;
	await loader({ context: { queryClient, user: { id: "user-a" } } });
	return queryClient;
}

describe("dashboard route loader", () => {
	beforeEach(() => {
		mocks.listWeights.mockReset().mockResolvedValue([]);
		mocks.getGoal.mockReset().mockResolvedValue(null);
		mocks.listPhotos.mockReset();
		mocks.listPhotosPage.mockReset().mockResolvedValue({
			items: [],
			nextCursor: null,
		});
		mocks.listPhotoDays.mockReset().mockResolvedValue([]);
	});

	it("does not wait for photo queries or load the full photo list", async () => {
		const pending = new Promise(() => {});
		mocks.listPhotosPage.mockReturnValue(pending);
		mocks.listPhotoDays.mockReturnValue(pending);

		const queryClient = await runLoader();

		expect(queryClient.getQueryData(["weights", "user-a"])).toEqual([]);
		expect(queryClient.getQueryData(["goal", "user-a"])).toBeNull();
		expect(mocks.listPhotosPage).toHaveBeenCalledWith({ data: { limit: 5 } });
		expect(mocks.listPhotoDays).toHaveBeenCalledOnce();
		expect(mocks.listPhotos).not.toHaveBeenCalled();
	});

	it("leaves failures to the dashboard instead of failing the route", async () => {
		const error = new Error("offline");
		mocks.listWeights.mockRejectedValue(error);
		mocks.getGoal.mockRejectedValue(error);
		mocks.listPhotosPage.mockRejectedValue(error);
		mocks.listPhotoDays.mockRejectedValue(error);

		await expect(runLoader()).resolves.toBeInstanceOf(QueryClient);
	});
});

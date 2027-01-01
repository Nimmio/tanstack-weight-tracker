// @vitest-environment node
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Dashboard } from "./components/Dashboard";

vi.mock("@tanstack/react-router", () => ({ Link: () => null }));
vi.mock("#/features/weights/server/weights", () => ({}));
vi.mock("#/features/goal/server/goal", () => ({}));
vi.mock("#/features/photos/server/photos", () => ({}));
vi.mock("#/features/settings/server/settings", () => ({}));

describe("dashboard server rendering", () => {
	it("renders only the skeleton, so no server-side date reaches the page", () => {
		// Even with prefetched data, the auth client has no session on the server.
		const queryClient = new QueryClient();
		queryClient.setQueryData(
			["weights", "user-a"],
			[
				{
					id: "entry-1",
					date: "2026-01-01",
					weightKg: 72,
					note: null,
					createdAt: "2026-01-01T00:00:00.000Z",
					updatedAt: "2026-01-01T00:00:00.000Z",
				},
			],
		);

		const html = renderToString(
			<QueryClientProvider client={queryClient}>
				<Dashboard />
			</QueryClientProvider>,
		);

		expect(html).toContain('data-slot="skeleton"');
		expect(html).not.toContain("<h1");
	});
});

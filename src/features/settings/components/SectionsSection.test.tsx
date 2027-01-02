import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SectionsSection } from "./SectionsSection";

const mocks = vi.hoisted(() => ({
	stored: {} as Record<string, unknown>,
	updateSections: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("#/lib/auth-client", () => ({
	authClient: { useSession: () => ({ data: { user: { id: "user-a" } } }) },
}));
vi.mock("../server/settings", () => ({
	getSettings: async () => ({ ...mocks.stored }),
	updateSections: mocks.updateSections,
}));

/** Renders the section and waits until the saved settings are loaded. */
async function renderSection() {
	render(
		<QueryClientProvider client={new QueryClient()}>
			<SectionsSection />
		</QueryClientProvider>,
	);
	await waitFor(() =>
		expect(screen.getByRole("switch", { name: "BMI" })).toBeEnabled(),
	);
}

describe("SectionsSection", () => {
	beforeEach(() => {
		vi.mocked(toast.error).mockReset();
		mocks.stored = {
			showMeasurements: false,
			showBmi: true,
			showStreak: true,
			showWeekSummary: true,
		};
		mocks.updateSections.mockReset();
	});

	it("shows the saved state of every section", async () => {
		await renderSection();

		expect(screen.getAllByRole("switch")).toHaveLength(4);
		expect(screen.getByRole("switch", { name: "BMI" })).toBeChecked();
		expect(
			screen.getByRole("switch", { name: "Body measurements" }),
		).not.toBeChecked();
	});

	it("saves only the changed section", async () => {
		mocks.updateSections.mockImplementation(async ({ data }) => {
			Object.assign(mocks.stored, data);
			return { ...mocks.stored };
		});
		await renderSection();

		fireEvent.click(screen.getByRole("switch", { name: "Streak" }));

		await waitFor(() =>
			expect(screen.getByRole("switch", { name: "Streak" })).not.toBeChecked(),
		);
		expect(mocks.updateSections).toHaveBeenCalledWith({
			data: { showStreak: false },
		});
		expect(screen.getByRole("switch", { name: "BMI" })).toBeChecked();
	});

	it("restores the switch and reports a failed save", async () => {
		mocks.updateSections.mockRejectedValue(new Error("offline"));
		await renderSection();

		fireEvent.click(screen.getByRole("switch", { name: "BMI" }));

		await waitFor(() => expect(toast.error).toHaveBeenCalled());
		await waitFor(() =>
			expect(screen.getByRole("switch", { name: "BMI" })).toBeChecked(),
		);
	});
});

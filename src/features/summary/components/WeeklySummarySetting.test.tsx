import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WeeklySummarySetting } from "./WeeklySummarySetting";

const mocks = vi.hoisted(() => ({
	update: vi.fn(),
	toastSuccess: vi.fn(),
	toastError: vi.fn(),
}));

vi.mock("#/features/settings/queries", () => ({
	useUpdateWeeklySummary: () => ({
		mutateAsync: mocks.update,
		isPending: false,
	}),
}));

vi.mock("sonner", () => ({
	toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

describe("WeeklySummarySetting", () => {
	beforeEach(() => {
		mocks.update.mockReset();
		mocks.update.mockResolvedValue({});
		mocks.toastSuccess.mockReset();
		mocks.toastError.mockReset();
	});

	it("is off by default and opts in when toggled", async () => {
		render(<WeeklySummarySetting initialEnabled={false} emailConfigured />);

		const toggle = screen.getByRole("switch", {
			name: "Weekly summary email",
		});
		expect(toggle).not.toBeChecked();
		fireEvent.click(toggle);

		await waitFor(() => {
			expect(mocks.update).toHaveBeenCalledWith({
				weeklySummary: true,
				timezone,
			});
		});
		expect(toggle).toBeChecked();
		expect(mocks.toastSuccess).toHaveBeenCalledWith("Saved");
	});

	it("shows which timezone the summary is sent in", () => {
		render(<WeeklySummarySetting initialEnabled={false} emailConfigured />);

		expect(
			screen.getByText(
				`Summaries are sent on Monday in your timezone (${timezone}).`,
			),
		).toBeInTheDocument();
	});

	it("explains when email is not configured", () => {
		render(
			<WeeklySummarySetting initialEnabled={false} emailConfigured={false} />,
		);

		expect(
			screen.getByText(/Email is not configured on this server/),
		).toBeInTheDocument();
		expect(
			screen.getByRole("switch", { name: "Weekly summary email" }),
		).toBeDisabled();
	});

	it("reverts the switch when saving fails", async () => {
		mocks.update.mockRejectedValue(new Error("network"));
		render(<WeeklySummarySetting initialEnabled={false} emailConfigured />);

		fireEvent.click(
			screen.getByRole("switch", { name: "Weekly summary email" }),
		);

		await waitFor(() => {
			expect(mocks.toastError).toHaveBeenCalledWith("Unable to save");
		});
		expect(
			screen.getByRole("switch", { name: "Weekly summary email" }),
		).not.toBeChecked();
	});
});

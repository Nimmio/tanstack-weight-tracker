import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RestoreDialog } from "./RestoreDialog";

const mocks = vi.hoisted(() => ({
	readBackup: vi.fn(),
	mutateAsync: vi.fn(),
	success: vi.fn(),
}));

vi.mock("../read-backup", () => ({ readBackup: mocks.readBackup }));
vi.mock("../queries", () => ({
	useRestoreBackup: () => ({
		mutateAsync: mocks.mutateAsync,
		isPending: false,
	}),
}));
vi.mock("sonner", () => ({
	toast: { success: mocks.success, error: vi.fn() },
}));
vi.mock("#/hooks/use-media-query", () => ({ useMediaQuery: () => true }));

const backup = {
	version: 1,
	settings: { weightUnit: "KG", heightCm: null },
	goals: [],
	weights: [{ date: "2026-01-01", weightKg: 80 }],
	measurements: [],
};
const result = {
	weights: 1,
	measurements: 0,
	goals: 0,
	keptCurrentGoal: true,
	settings: false,
};

const choose = () =>
	userEvent.upload(
		screen.getByLabelText("ZIP file"),
		new File(["zip"], "backup.zip", { type: "application/zip" }),
	);
const restoreButton = () => screen.getByRole("button", { name: "Restore" });

describe("RestoreDialog", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.readBackup.mockResolvedValue(backup);
		mocks.mutateAsync.mockResolvedValue(result);
	});

	it("explains an invalid file and keeps restoring disabled", async () => {
		mocks.readBackup.mockResolvedValue(null);
		render(<RestoreDialog open onOpenChange={vi.fn()} />);
		await choose();
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"not a valid backup",
		);
		expect(restoreButton()).toBeDisabled();
	});

	it("leaves settings alone when switched off and reports a kept goal", async () => {
		render(<RestoreDialog open onOpenChange={vi.fn()} />);
		await choose();
		expect(await screen.findByText(/Weights: 1/)).toBeVisible();
		await userEvent.click(screen.getByRole("switch"));
		await userEvent.click(restoreButton());
		expect(mocks.mutateAsync).toHaveBeenCalledWith({
			backup,
			applySettings: false,
		});
		expect(await screen.findByText(/current goal was kept/)).toBeVisible();
		expect(screen.queryByText("Settings were applied.")).toBeNull();
	});

	it("still reports success when it was closed while saving", async () => {
		let finish: (value: typeof result) => void = () => {};
		mocks.mutateAsync.mockReturnValue(
			new Promise((resolve) => {
				finish = resolve;
			}),
		);
		const view = render(<RestoreDialog open onOpenChange={vi.fn()} />);
		await choose();
		await waitFor(() => expect(restoreButton()).toBeEnabled());
		await userEvent.click(restoreButton());
		view.unmount();
		finish(result);
		await waitFor(() =>
			expect(mocks.success).toHaveBeenCalledWith("Backup restored"),
		);
	});
});

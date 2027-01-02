import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "#/lib/errors";
import { DataAccountSection } from "./DataAccountSection";

const entry = {
	id: "entry-1",
	date: "2026-01-01",
	weightKg: 72,
	note: null,
	createdAt: "2026-01-01T00:00:00.000Z",
	updatedAt: "2026-01-01T00:00:00.000Z",
};

const mocks = vi.hoisted(() => ({
	weights: {
		data: [] as (typeof entry)[],
		isLoading: false,
	},
	downloadWeightCsv: vi.fn(),
	downloadExportZip: vi.fn(),
	deleteAccount: vi.fn(),
	toastError: vi.fn(),
	toastSuccess: vi.fn(),
	clear: vi.fn(),
	invalidate: vi.fn(),
	navigate: vi.fn(),
}));

vi.mock("#/features/weights/queries", () => ({
	useWeights: () => mocks.weights,
}));

vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => "KG",
}));

vi.mock("#/features/settings/server/account", () => ({
	deleteAccount: mocks.deleteAccount,
}));

vi.mock("#/features/export/download", () => ({
	downloadExportZip: mocks.downloadExportZip,
}));

vi.mock("#/lib/weight-csv", () => ({
	downloadWeightCsv: mocks.downloadWeightCsv,
}));

vi.mock("@tanstack/react-router", () => ({
	useRouter: () => ({
		invalidate: mocks.invalidate,
		navigate: mocks.navigate,
	}),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@tanstack/react-query")>();
	return {
		...actual,
		useQueryClient: () => ({ clear: mocks.clear }),
	};
});

vi.mock("sonner", () => ({
	toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

describe("DataAccountSection", () => {
	beforeEach(() => {
		mocks.weights = { data: [], isLoading: false };
		mocks.downloadWeightCsv.mockReset();
		mocks.downloadExportZip.mockReset();
		mocks.downloadExportZip.mockResolvedValue(undefined);
		mocks.deleteAccount.mockReset();
		mocks.deleteAccount.mockResolvedValue({ deleted: true });
		mocks.toastError.mockReset();
		mocks.toastSuccess.mockReset();
		mocks.clear.mockReset();
		mocks.invalidate.mockReset();
		mocks.invalidate.mockResolvedValue(undefined);
		mocks.navigate.mockReset();
		mocks.navigate.mockResolvedValue(undefined);
	});

	it("marks ZIP as the primary action and disables CSV without entries", () => {
		render(<DataAccountSection />);

		const zip = screen.getByRole("button", {
			name: /Download all data \(ZIP\)/,
		});
		const csv = screen.getByRole("button", {
			name: /Download weights CSV/,
		});

		expect(zip).toHaveAttribute("data-variant", "default");
		expect(csv).toHaveAttribute("data-variant", "outline");
		expect(csv).toBeDisabled();
		expect(csv).toHaveAccessibleDescription("No entries yet");
		expect(screen.getByText("No entries yet")).toBeInTheDocument();
	});

	it("downloads the CSV when entries exist", () => {
		mocks.weights = { data: [entry], isLoading: false };
		render(<DataAccountSection />);

		const csv = screen.getByRole("button", {
			name: /Download weights CSV/,
		});
		expect(csv).toBeEnabled();
		fireEvent.click(csv);

		expect(mocks.downloadWeightCsv).toHaveBeenCalledWith(
			"weight-tracker-data.csv",
			[entry],
			"KG",
		);
	});

	it("lists what gets deleted and offers an export before deleting", async () => {
		render(<DataAccountSection />);

		fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

		expect(
			await screen.findByText(/Confirm with your password/),
		).toBeInTheDocument();
		for (const item of [
			"Weight entries",
			"Progress photos",
			"Body measurements",
			"Goals and goal history",
		]) {
			expect(screen.getByText(item)).toBeInTheDocument();
		}

		fireEvent.click(screen.getByRole("button", { name: "Export first" }));
		expect(mocks.downloadExportZip).toHaveBeenCalledOnce();

		fireEvent.change(screen.getByLabelText("Confirm your password"), {
			target: { value: "secret" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

		await waitFor(() => {
			expect(mocks.deleteAccount).toHaveBeenCalledWith({
				data: { password: "secret" },
			});
		});
		expect(mocks.clear).toHaveBeenCalled();
		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/login" });
	});

	it("shows the same exporting state on both export buttons and a success toast", async () => {
		let resolveExport: () => void = () => {};
		mocks.downloadExportZip.mockReturnValue(
			new Promise<void>((resolve) => {
				resolveExport = resolve;
			}),
		);
		render(<DataAccountSection />);

		fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
		await screen.findByText(/Confirm with your password/);

		fireEvent.click(screen.getByRole("button", { name: "Export first" }));

		// The modal dialog hides the card from the accessibility tree, so match
		// both labels by text to verify the shared state.
		const exportingLabels = await screen.findAllByText("Exporting...");
		expect(exportingLabels).toHaveLength(2);
		for (const label of exportingLabels) {
			const button = label.closest("button");
			expect(button).toBeDisabled();
			expect(button).toHaveAttribute("aria-busy", "true");
		}

		resolveExport();

		await waitFor(() => {
			expect(mocks.toastSuccess).toHaveBeenCalledWith("Export downloaded");
		});
		await waitFor(() => {
			expect(
				screen.getByRole("button", {
					name: /Download all data \(ZIP\)/,
					hidden: true,
				}),
			).toBeEnabled();
		});
		expect(
			screen.getByRole("button", { name: "Export first" }),
		).not.toHaveAttribute("aria-busy", "true");
	});

	it("clears the password when the delete dialog is cancelled or succeeds", async () => {
		render(<DataAccountSection />);

		fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
		await screen.findByText(/Confirm with your password/);
		fireEvent.change(screen.getByLabelText("Confirm your password"), {
			target: { value: "secret" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
		await waitFor(() => {
			expect(
				screen.queryByLabelText("Confirm your password"),
			).not.toBeInTheDocument();
		});

		fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
		await screen.findByText(/Confirm with your password/);
		expect(screen.getByLabelText("Confirm your password")).toHaveValue("");

		fireEvent.change(screen.getByLabelText("Confirm your password"), {
			target: { value: "secret" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
		await waitFor(() => {
			expect(mocks.deleteAccount).toHaveBeenCalledWith({
				data: { password: "secret" },
			});
		});
		await waitFor(() => {
			expect(
				screen.queryByLabelText("Confirm your password"),
			).not.toBeInTheDocument();
		});

		fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
		await screen.findByText(/Confirm with your password/);
		expect(screen.getByLabelText("Confirm your password")).toHaveValue("");
	});

	it("shows a safe message when deletion fails", async () => {
		mocks.deleteAccount.mockRejectedValue(new Error("Database exploded"));
		render(<DataAccountSection />);

		fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
		await screen.findByText(/Confirm with your password/);
		fireEvent.change(screen.getByLabelText("Confirm your password"), {
			target: { value: "wrong" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

		await waitFor(() => {
			expect(mocks.toastError).toHaveBeenCalledWith("Unable to delete account");
		});
	});

	async function submitPassword(value: string) {
		fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
		await screen.findByText(/Confirm with your password/);
		const input = screen.getByLabelText("Confirm your password");
		fireEvent.change(input, { target: { value } });
		fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
		return input;
	}

	it("shows a wrong password at the field instead of a toast", async () => {
		mocks.deleteAccount.mockRejectedValue(
			new AppError("Invalid password", "INVALID"),
		);
		render(<DataAccountSection />);

		const input = await submitPassword("wrong");

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Invalid password",
		);
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAccessibleDescription("Invalid password");
		expect(input).toHaveFocus();
		expect(mocks.toastError).not.toHaveBeenCalled();

		fireEvent.change(input, { target: { value: "wrong2" } });
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(input).not.toHaveAttribute("aria-invalid", "true");
		expect(input).not.toHaveAttribute("aria-describedby");
	});

	it("forgets the wrong-password message when the dialog closes", async () => {
		mocks.deleteAccount.mockRejectedValue(
			new AppError("Invalid password", "INVALID"),
		);
		render(<DataAccountSection />);
		await submitPassword("wrong");
		await screen.findByRole("alert");

		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
		await waitFor(() => {
			expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
		});
		fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
		await screen.findByText(/Confirm with your password/);

		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});
});

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ImportWeightsDialog } from "./ImportWeightsDialog";

const mocks = vi.hoisted(() => ({
	importWeights: vi.fn(),
	onOpenChange: vi.fn(),
	toastError: vi.fn(),
}));

vi.mock("../queries", () => ({
	useWeights: () => ({ data: [{ date: "2026-01-01", weightKg: 72.5 }] }),
	useImportWeights: () => ({
		mutateAsync: mocks.importWeights,
		isPending: false,
	}),
}));

vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => "KG",
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: mocks.toastError },
}));

/**
 * Selects a CSV file in the import dialog.
 *
 * @param content - File contents.
 * @param name - File name.
 */
function selectFile(content: string, name = "weights.csv") {
	const file = new File([content], name, { type: "text/csv" });
	const input = screen.getByLabelText("CSV file") as HTMLInputElement;
	fireEvent.change(input, { target: { files: [file] } });
}

describe("ImportWeightsDialog", () => {
	beforeEach(() => {
		mocks.importWeights.mockReset();
		mocks.importWeights.mockResolvedValue({
			created: 2,
			skipped: 1,
			updated: 0,
		});
		mocks.onOpenChange.mockReset();
		mocks.toastError.mockReset();
	});

	it("previews rows, lists errors, and writes nothing before confirming", async () => {
		render(<ImportWeightsDialog open onOpenChange={mocks.onOpenChange} />);

		selectFile(
			"date,weight,note\n2026-01-02,72.4,Good\n2026-01-03,71.5,Also good\n2026-01-04,nope,Bad\n",
		);

		expect(
			await screen.findByRole("button", { name: "Import 2 entries" }),
		).toBeEnabled();
		expect(
			screen.getByText("Line 4: Enter a valid weight"),
		).toBeInTheDocument();
		expect(mocks.importWeights).not.toHaveBeenCalled();

		fireEvent.click(screen.getByRole("button", { name: "Import 2 entries" }));

		await waitFor(() => {
			expect(mocks.importWeights).toHaveBeenCalledWith({
				entries: [
					{ date: "2026-01-02", weightKg: 72.4, note: "Good" },
					{ date: "2026-01-03", weightKg: 71.5, note: "Also good" },
				],
				mode: "skip",
			});
		});
		expect(
			await screen.findByText(
				"Added: 2. Replaced: 0. Skipped because the day already had an entry: 1.",
			),
		).toBeInTheDocument();

		fireEvent.click(screen.getByRole("button", { name: "Done" }));
		expect(mocks.onOpenChange).toHaveBeenCalledWith(false);
	});

	it("points out unusual values but still allows the import", async () => {
		render(<ImportWeightsDialog open onOpenChange={mocks.onOpenChange} />);

		selectFile(
			"date,weight\n2026-01-02,27.4\n2026-01-03,72.4\n2026-01-04,72\n",
		);

		expect(await screen.findByRole("status")).toHaveTextContent(
			/Unusual values: 1\..*Jan 2, 2026/,
		);
		expect(
			screen.getByRole("button", { name: "Import 3 entries" }),
		).toBeEnabled();
	});

	it("does not warn about a row that will be skipped", async () => {
		render(<ImportWeightsDialog open onOpenChange={mocks.onOpenChange} />);

		selectFile("date,weight\n2026-01-01,27.4\n2026-01-03,72.4\n");

		expect(
			await screen.findByRole("button", { name: "Import 2 entries" }),
		).toBeEnabled();
		expect(screen.queryByText(/Unusual values/)).not.toBeInTheDocument();
	});

	it("shows header errors instead of enabling the import button", async () => {
		render(<ImportWeightsDialog open onOpenChange={mocks.onOpenChange} />);

		selectFile("foo,bar\n1,2\n");

		expect(
			await screen.findByText(
				"Line 1: Unsupported file header. Include date and weight columns.",
			),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Import 0 entries" }),
		).toBeDisabled();
	});

	it("converts pounds to kilograms before importing", async () => {
		render(<ImportWeightsDialog open onOpenChange={mocks.onOpenChange} />);

		fireEvent.click(screen.getByRole("radio", { name: "Pounds" }));
		selectFile("date,weight\n2026-01-02,150\n");

		expect(
			await screen.findByRole("button", { name: "Import 1 entry" }),
		).toBeEnabled();
		expect(screen.getByText("150.0 lb")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Import 1 entry" }));

		await waitFor(() => {
			expect(mocks.importWeights).toHaveBeenCalledOnce();
		});
		const call = mocks.importWeights.mock.calls[0]?.[0] as {
			entries: Array<{ weightKg: number }>;
		};
		// The schema rounds to the DB precision (2 decimals), so 150 lb -> 68.04 kg.
		expect(call.entries[0]?.weightKg).toBe(68.04);
	});

	it("shows a safe localized toast when the server rejects the import", async () => {
		mocks.importWeights.mockRejectedValue(new Error("Entry limit reached"));
		render(<ImportWeightsDialog open onOpenChange={mocks.onOpenChange} />);

		selectFile("date,weight\n2026-01-02,72\n");
		fireEvent.click(
			await screen.findByRole("button", { name: "Import 1 entry" }),
		);

		await waitFor(() => {
			expect(mocks.toastError).toHaveBeenCalledWith("Unable to save");
		});
	});

	const headerHint = "Unit taken from the column header. You can change it.";

	it("takes the unit from the header and says so", async () => {
		render(<ImportWeightsDialog open onOpenChange={mocks.onOpenChange} />);
		expect(screen.queryByText(headerHint)).not.toBeInTheDocument();

		selectFile("date,weight (lb)\n2026-01-02,190\n");

		expect(await screen.findByText(headerHint)).toBeInTheDocument();
		expect(screen.getByRole("radio", { name: "Pounds" })).toBeChecked();
		expect(screen.getByText("190.0 lb")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Import 1 entry" }));
		await waitFor(() => {
			expect(mocks.importWeights).toHaveBeenCalledWith({
				entries: [{ date: "2026-01-02", weightKg: 86.18 }],
				mode: "skip",
			});
		});
	});

	it("lets the user override the unit from the header", async () => {
		render(<ImportWeightsDialog open onOpenChange={mocks.onOpenChange} />);
		selectFile("date,weight (lb)\n2026-01-02,90\n");
		await screen.findByText(headerHint);

		fireEvent.click(screen.getByRole("radio", { name: "Kilograms" }));

		expect(screen.queryByText(headerHint)).not.toBeInTheDocument();
		expect(screen.getByText("90.0 kg")).toBeInTheDocument();
	});

	it("keeps a unit chosen before the file was selected", async () => {
		render(<ImportWeightsDialog open onOpenChange={mocks.onOpenChange} />);
		fireEvent.click(screen.getByRole("radio", { name: "Pounds" }));
		selectFile("date,weight (kg)\n2026-01-02,150\n");

		expect(await screen.findByText("150.0 lb")).toBeInTheDocument();
		expect(screen.queryByText(headerHint)).not.toBeInTheDocument();
	});

	it("returns to the profile unit for a second file without a unit", async () => {
		render(<ImportWeightsDialog open onOpenChange={mocks.onOpenChange} />);
		selectFile("date,weight (lb)\n2026-01-02,190\n");
		await screen.findByText("190.0 lb");

		selectFile("date,weight\n2026-01-03,80\n", "second.csv");

		expect(await screen.findByText("80.0 kg")).toBeInTheDocument();
		expect(screen.getByRole("radio", { name: "Kilograms" })).toBeChecked();
		expect(screen.queryByText(headerHint)).not.toBeInTheDocument();
	});

	const replaceWarning =
		/^Replacing overwrites the weights you already saved for these days\./;

	it("skips existing days by default and warns before replacing them", async () => {
		mocks.importWeights.mockResolvedValue({
			created: 1,
			skipped: 0,
			updated: 2,
		});
		render(<ImportWeightsDialog open onOpenChange={mocks.onOpenChange} />);
		expect(screen.getByRole("radio", { name: "Skip" })).toBeChecked();
		expect(screen.queryByText(replaceWarning)).not.toBeInTheDocument();

		fireEvent.click(screen.getByRole("radio", { name: "Replace" }));
		expect(screen.getByText(replaceWarning)).toBeInTheDocument();

		selectFile("date,weight\n2026-01-02,72\n");
		fireEvent.click(
			await screen.findByRole("button", { name: "Import 1 entry" }),
		);

		await waitFor(() => {
			expect(mocks.importWeights).toHaveBeenCalledWith({
				entries: [{ date: "2026-01-02", weightKg: 72 }],
				mode: "update",
			});
		});
		expect(
			await screen.findByText(
				"Added: 1. Replaced: 2. Skipped because the day already had an entry: 0.",
			),
		).toBeInTheDocument();
	});

	it("returns to skipping after the dialog was closed", () => {
		render(<ImportWeightsDialog open onOpenChange={mocks.onOpenChange} />);
		fireEvent.click(screen.getByRole("radio", { name: "Replace" }));

		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

		expect(screen.getByRole("radio", { name: "Skip" })).toBeChecked();
	});
});

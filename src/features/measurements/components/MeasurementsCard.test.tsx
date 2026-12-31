import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { cloneElement, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { todayIso } from "#/lib/dates";
import { MeasurementsCard } from "./MeasurementsCard";

const mocks = vi.hoisted(() => ({
	save: vi.fn(),
	toastSuccess: vi.fn(),
	toastError: vi.fn(),
	unit: "KG" as "KG" | "LB",
	isError: false,
	refetch: vi.fn(),
	measurements: [
		{
			id: "m1",
			date: "2026-01-01",
			type: "WAIST" as const,
			value: 80,
			createdAt: "2026-01-01T00:00:00.000Z",
			updatedAt: "2026-01-01T00:00:00.000Z",
		},
	],
}));

vi.mock("../queries", () => ({
	useMeasurements: () => ({
		isLoading: false,
		isError: mocks.isError,
		data: mocks.measurements,
		refetch: mocks.refetch,
	}),
	useSaveMeasurement: () => ({
		mutateAsync: mocks.save,
		isPending: false,
	}),
}));

vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => mocks.unit,
}));

vi.mock("sonner", () => ({
	toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

vi.mock("recharts", async () => {
	const actual = await vi.importActual<typeof import("recharts")>("recharts");
	return {
		...actual,
		ResponsiveContainer: ({ children }: { children: ReactElement }) =>
			cloneElement(children as ReactElement<Record<string, unknown>>, {
				width: 400,
				height: 180,
			}),
	};
});

describe("MeasurementsCard", () => {
	beforeEach(() => {
		mocks.save.mockReset();
		mocks.save.mockResolvedValue({});
		mocks.toastSuccess.mockReset();
		mocks.toastError.mockReset();
		mocks.unit = "KG";
		mocks.isError = false;
		mocks.refetch.mockReset();
	});

	it("saves a waist measurement in centimeters", async () => {
		render(<MeasurementsCard />);

		expect(screen.getByText("Body measurements")).toBeInTheDocument();
		expect(
			screen.getByRole("figure", { name: "Waist trend" }),
		).toBeInTheDocument();
		fireEvent.change(screen.getByLabelText("Value (cm)"), {
			target: { value: "79.5" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.save).toHaveBeenCalledWith({
				date: todayIso(),
				type: "WAIST",
				value: 79.5,
			});
		});
		expect(mocks.toastSuccess).toHaveBeenCalledWith("Measurement saved");
	});

	it("converts inches to centimeters and saves body fat as a percentage", async () => {
		mocks.unit = "LB";
		render(<MeasurementsCard />);

		expect(screen.getByLabelText("Value (in)")).toBeInTheDocument();
		fireEvent.change(screen.getByLabelText("Value (in)"), {
			target: { value: "31.5" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => {
			expect(mocks.save).toHaveBeenCalledWith({
				date: todayIso(),
				type: "WAIST",
				value: 80.01,
			});
		});

		fireEvent.click(screen.getByRole("radio", { name: "Body fat" }));
		expect(screen.getByLabelText("Value (%)")).toBeInTheDocument();
		fireEvent.change(screen.getByLabelText("Value (%)"), {
			target: { value: "22.5" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => {
			expect(mocks.save).toHaveBeenLastCalledWith({
				date: todayIso(),
				type: "BODY_FAT",
				value: 22.5,
			});
		});
	});

	it("validates out-of-range values", async () => {
		render(<MeasurementsCard />);

		fireEvent.change(screen.getByLabelText("Value (cm)"), {
			target: { value: "10" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		expect(
			await screen.findByText("Enter a length between 20 and 300 cm"),
		).toBeInTheDocument();
		expect(mocks.save).not.toHaveBeenCalled();
	});

	it("accepts a comma decimal and rejects malformed input without crashing", async () => {
		render(<MeasurementsCard />);

		const input = screen.getByLabelText("Value (cm)");
		fireEvent.change(input, { target: { value: "79,5" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => {
			expect(mocks.save).toHaveBeenCalledWith({
				date: todayIso(),
				type: "WAIST",
				value: 79.5,
			});
		});

		mocks.save.mockClear();
		fireEvent.change(input, { target: { value: "1,2,3" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Enter a length between 20 and 300 cm",
		);
		expect(mocks.save).not.toHaveBeenCalled();
	});

	it("shows save errors inline instead of only as a toast", async () => {
		mocks.save.mockRejectedValue(new Error("network"));
		render(<MeasurementsCard />);

		fireEvent.change(screen.getByLabelText("Value (cm)"), {
			target: { value: "80" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Unable to save measurement",
		);
		expect(mocks.toastError).toHaveBeenCalledWith("Unable to save measurement");
	});

	it("shows a query error with retry instead of the empty chart", () => {
		mocks.isError = true;
		render(<MeasurementsCard />);

		expect(screen.getByText("Couldn't load your data.")).toBeInTheDocument();
		expect(screen.queryByText("No measurements yet.")).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		expect(mocks.refetch).toHaveBeenCalled();
	});
});

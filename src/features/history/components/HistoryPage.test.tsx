import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HistoryPage } from "./HistoryPage";

const mocks = vi.hoisted(() => ({ showMeasurements: false }));

vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => "KG",
	useSettings: () => ({ data: { showMeasurements: mocks.showMeasurements } }),
}));
vi.mock("#/features/weights/queries", () => ({
	useWeightMonths: () => ({ data: [] }),
	useWeightsPage: () => ({ data: { pages: [] } }),
}));
vi.mock("#/features/weights/server/weights", () => ({ listWeights: vi.fn() }));
vi.mock("#/features/weights/components/WeightTable", () => ({
	WeightTable: () => null,
}));
vi.mock("./HistoryToolbar", () => ({ HistoryToolbar: () => null }));
vi.mock("./HistoryEmptyState", () => ({
	HistoryEmptyState: () => <div>No entries</div>,
}));
vi.mock("#/features/measurements/components/MeasurementsCard", () => ({
	MeasurementsCard: () => <div>Measurements card</div>,
}));

describe("HistoryPage", () => {
	beforeEach(() => {
		mocks.showMeasurements = false;
	});

	it("leaves out body measurements unless they are switched on", async () => {
		const { container } = render(<HistoryPage />);

		expect(await screen.findByText("No entries")).toBeInTheDocument();
		expect(screen.queryByText("Measurements card")).not.toBeInTheDocument();
		expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it("shows body measurements when switched on", async () => {
		mocks.showMeasurements = true;
		render(<HistoryPage />);

		expect(await screen.findByText("Measurements card")).toBeInTheDocument();
	});
});

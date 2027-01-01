import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MeasurementDto } from "../server/measurements.repo";
import { MeasurementsList } from "./MeasurementsList";

const mocks = vi.hoisted(() => ({
	save: vi.fn(),
	remove: vi.fn(),
	toastSuccess: vi.fn(),
	toastError: vi.fn(),
}));

vi.mock("../queries", () => ({
	useSaveMeasurement: () => ({ mutateAsync: mocks.save, isPending: false }),
	useRemoveMeasurement: () => ({ mutateAsync: mocks.remove, isPending: false }),
}));

vi.mock("sonner", () => ({
	toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const entries: MeasurementDto[] = [
	["m1", "2026-01-01", 92],
	["m3", "2026-01-03", 90.5],
	["m2", "2026-01-02", 29],
].map(([id, date, value]) => ({
	id: String(id),
	date: String(date),
	type: "WAIST",
	value: Number(value),
	createdAt: "2026-01-01T00:00:00.000Z",
	updatedAt: "2026-01-01T00:00:00.000Z",
}));

/** Renders the list and deletes the entry from January 2. */
function deleteSecond() {
	render(
		<MeasurementsList
			entries={entries}
			typeLabel="Waist"
			formatValue={(value) => `${value} cm`}
		/>,
	);
	fireEvent.click(
		screen.getByRole("button", { name: "Delete Waist from Jan 2, 2026" }),
	);
}

describe("MeasurementsList", () => {
	beforeEach(() => {
		mocks.save.mockReset().mockResolvedValue({});
		mocks.remove.mockReset().mockResolvedValue({ removed: true });
		mocks.toastSuccess.mockReset();
		mocks.toastError.mockReset();
	});

	it("shows the newest value first", () => {
		render(
			<MeasurementsList
				entries={entries}
				typeLabel="Waist"
				formatValue={(value) => `${value} cm`}
			/>,
		);

		expect(
			screen.getAllByRole("listitem").map((item) => item.textContent),
		).toEqual(["Jan 3, 202690.5 cm", "Jan 2, 202629 cm", "Jan 1, 202692 cm"]);
	});

	it("deletes the chosen value and restores it on undo", async () => {
		deleteSecond();

		await waitFor(() => {
			expect(mocks.toastSuccess).toHaveBeenCalledWith(
				"Measurement deleted",
				expect.objectContaining({
					action: expect.objectContaining({ label: "Undo" }),
				}),
			);
		});
		expect(mocks.remove).toHaveBeenCalledExactlyOnceWith("m2");
		expect(mocks.save).not.toHaveBeenCalled();

		mocks.toastSuccess.mock.calls[0]?.[1].action.onClick();
		await waitFor(() => {
			expect(mocks.toastSuccess).toHaveBeenLastCalledWith("Measurement saved");
		});
		expect(mocks.save).toHaveBeenCalledExactlyOnceWith({
			date: "2026-01-02",
			type: "WAIST",
			value: 29,
		});
	});

	it("reports a failed delete without offering undo", async () => {
		mocks.remove.mockRejectedValue(new Error("network"));
		deleteSecond();

		await waitFor(() => {
			expect(mocks.toastError).toHaveBeenCalledWith(
				"Unable to delete measurement",
			);
		});
		expect(mocks.toastSuccess).not.toHaveBeenCalled();
	});

	it("reports a failed undo", async () => {
		mocks.save.mockRejectedValue(new Error("network"));
		deleteSecond();
		await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());

		mocks.toastSuccess.mock.calls[0]?.[1].action.onClick();

		await waitFor(() => {
			expect(mocks.toastError).toHaveBeenCalledWith(
				"Unable to save measurement",
			);
		});
	});
});

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HeightForm } from "./HeightForm";

const mocks = vi.hoisted(() => ({
	updateHeight: vi.fn(),
	toastSuccess: vi.fn(),
	toastError: vi.fn(),
}));

vi.mock("../queries", () => ({
	useUpdateHeight: () => ({
		mutateAsync: mocks.updateHeight,
		isPending: false,
	}),
}));

vi.mock("sonner", () => ({
	toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

describe("HeightForm", () => {
	beforeEach(() => {
		mocks.updateHeight.mockReset();
		mocks.updateHeight.mockResolvedValue({});
		mocks.toastSuccess.mockReset();
		mocks.toastError.mockReset();
	});

	it("saves height in centimeters", async () => {
		render(<HeightForm initialHeightCm={null} unit="KG" />);

		fireEvent.change(screen.getByLabelText("Height (cm)"), {
			target: { value: "175.5" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.updateHeight).toHaveBeenCalledWith({ heightCm: 175.5 });
		});
		expect(mocks.toastSuccess).toHaveBeenCalledWith("Saved");
	});

	it("clears height when the field is emptied", async () => {
		render(<HeightForm initialHeightCm={175} unit="KG" />);

		fireEvent.change(screen.getByLabelText("Height (cm)"), {
			target: { value: "" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.updateHeight).toHaveBeenCalledWith({ heightCm: null });
		});
	});

	it("rejects heights outside 100-250 cm", async () => {
		render(<HeightForm initialHeightCm={null} unit="KG" />);

		fireEvent.change(screen.getByLabelText("Height (cm)"), {
			target: { value: "90" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		expect(
			await screen.findByText("Height must be at least 100 cm"),
		).toBeInTheDocument();
		expect(mocks.updateHeight).not.toHaveBeenCalled();
	});

	it("shows and saves feet and inches when the unit is pounds", async () => {
		render(<HeightForm initialHeightCm={175} unit="LB" />);

		expect(screen.getByLabelText("Height (ft)")).toHaveValue(5);
		expect(screen.getByLabelText("Inches")).toHaveValue(8.9);

		fireEvent.change(screen.getByLabelText("Height (ft)"), {
			target: { value: "5" },
		});
		fireEvent.change(screen.getByLabelText("Inches"), {
			target: { value: "10" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.updateHeight).toHaveBeenCalledWith({
				heightCm: 177.8,
			});
		});
	});
});

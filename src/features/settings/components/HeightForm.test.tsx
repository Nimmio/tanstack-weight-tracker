import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { m } from "#/paraglide/messages";
import { overwriteGetLocale } from "#/paraglide/runtime";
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

	it("accepts a decimal comma in centimeters", async () => {
		render(<HeightForm initialHeightCm={null} unit="KG" />);

		fireEvent.change(screen.getByLabelText("Height (cm)"), {
			target: { value: "175,5" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.updateHeight).toHaveBeenCalledWith({ heightCm: 175.5 });
		});
	});

	it("accepts a decimal comma in inches", async () => {
		render(<HeightForm initialHeightCm={null} unit="LB" />);

		fireEvent.change(screen.getByLabelText("Height (ft)"), {
			target: { value: "5" },
		});
		fireEvent.change(screen.getByLabelText("Inches"), {
			target: { value: "8,9" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.updateHeight).toHaveBeenCalledWith({ heightCm: 175 });
		});
	});

	it("counts a single empty feet or inches field as zero", async () => {
		render(<HeightForm initialHeightCm={null} unit="LB" />);

		fireEvent.change(screen.getByLabelText("Height (ft)"), {
			target: { value: "6" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.updateHeight).toHaveBeenCalledWith({ heightCm: 182.9 });
		});
	});

	it.each([
		["KG", "Height (cm)"],
		["LB", "Inches"],
	] as const)("rejects invalid text in %s mode", async (unit, label) => {
		render(<HeightForm initialHeightCm={175} unit={unit} />);

		fireEvent.change(screen.getByLabelText(label), {
			target: { value: "abc" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			m.check_values(),
		);
		expect(mocks.updateHeight).not.toHaveBeenCalled();
	});

	it("prefills the saved height with a comma in German", () => {
		overwriteGetLocale(() => "de");
		try {
			render(<HeightForm initialHeightCm={175.5} unit="KG" />);
			expect(screen.getByRole("textbox")).toHaveValue("175,5");
		} finally {
			overwriteGetLocale(() => "en");
		}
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

		expect(screen.getByLabelText("Height (ft)")).toHaveValue("5");
		expect(screen.getByLabelText("Inches")).toHaveValue("8.9");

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

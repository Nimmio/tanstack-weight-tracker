import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WelcomeCard } from "./WelcomeCard";

const mocks = vi.hoisted(() => ({
	create: vi.fn(),
	updateUnit: vi.fn(),
	unit: "KG" as "KG" | "LB",
}));

vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => mocks.unit,
	useUpdateWeightUnit: () => ({
		mutate: mocks.updateUnit,
		isPending: false,
	}),
}));

vi.mock("#/features/weights/queries", () => ({
	useCreateWeight: () => ({ mutateAsync: mocks.create, isPending: false }),
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));

describe("WelcomeCard", () => {
	beforeEach(() => {
		mocks.create.mockReset();
		mocks.updateUnit.mockReset();
		mocks.unit = "KG";
	});

	it("does not autofocus the weight input", () => {
		render(<WelcomeCard />);

		expect(screen.getByLabelText("Weight (kg)")).not.toHaveFocus();
	});

	it.each(["0", "-5"])("rejects a non-positive weight value %s", (value) => {
		render(<WelcomeCard />);

		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value },
		});
		fireEvent.click(screen.getByRole("button", { name: "Add weight" }));

		expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid weight");
		expect(mocks.create).not.toHaveBeenCalled();
	});

	it.each([
		["KG", "884", "Weight must be at most 500 kg"],
		["KG", "8,8", "Weight must be at least 20 kg"],
		["LB", "20", "Weight must be at least 44.1 lb"],
	] as const)("names the limit for %s %s", (unit, value, message) => {
		mocks.unit = unit;
		render(<WelcomeCard />);

		fireEvent.change(screen.getByRole("textbox"), { target: { value } });
		fireEvent.click(screen.getByRole("button", { name: "Add weight" }));

		expect(screen.getByRole("alert")).toHaveTextContent(message);
		expect(mocks.create).not.toHaveBeenCalled();
	});

	it.each(["72.4", "72,4"])(
		"creates the first entry from %s",
		async (value) => {
			mocks.create.mockResolvedValue({});
			render(<WelcomeCard />);

			fireEvent.change(screen.getByLabelText("Weight (kg)"), {
				target: { value },
			});
			fireEvent.click(screen.getByRole("button", { name: "Add weight" }));

			await waitFor(() => {
				expect(mocks.create).toHaveBeenCalledWith(
					expect.objectContaining({ weightKg: 72.4 }),
				);
			});
		},
	);

	it("switches the unit directly from the welcome card", () => {
		render(<WelcomeCard />);

		fireEvent.click(screen.getByRole("radio", { name: "Pounds" }));

		expect(mocks.updateUnit).toHaveBeenCalledWith({ weightUnit: "LB" });
	});

	it("shows a localized fallback instead of raw server error text", async () => {
		mocks.create.mockRejectedValue(new Error("Database exploded"));
		render(<WelcomeCard />);

		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value: "72.4" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Add weight" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Unable to save",
		);
		expect(screen.queryByText("Database exploded")).not.toBeInTheDocument();
	});
});

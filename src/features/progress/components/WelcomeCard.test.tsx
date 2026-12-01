import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WelcomeCard } from "./WelcomeCard";

const mocks = vi.hoisted(() => ({
	create: vi.fn(),
}));

vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => "KG",
}));

vi.mock("#/features/weights/queries", () => ({
	useCreateWeight: () => ({ mutateAsync: mocks.create, isPending: false }),
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));

describe("WelcomeCard", () => {
	it("creates the first weight entry", async () => {
		mocks.create.mockResolvedValue({});
		render(<WelcomeCard />);

		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value: "72.4" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Add weight" }));

		await waitFor(() => {
			expect(mocks.create).toHaveBeenCalledWith(
				expect.objectContaining({ weightKg: 72.4 }),
			);
		});
	});
});

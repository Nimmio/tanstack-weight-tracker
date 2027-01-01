import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GoalForm } from "./GoalForm";

describe("GoalForm", () => {
	it("converts a pound goal to kilograms", async () => {
		const onSubmit = vi.fn().mockResolvedValue(undefined);
		render(<GoalForm unit="LB" onSubmit={onSubmit} />);

		fireEvent.change(screen.getByLabelText("Target weight (lb)"), {
			target: { value: "154.3" },
		});
		fireEvent.change(screen.getByLabelText("Start weight (lb, optional)"), {
			target: { value: "176.4" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save goal" }));

		await waitFor(() => expect(onSubmit).toHaveBeenCalled());
		const values = onSubmit.mock.calls[0][0];
		expect(values.targetWeightKg).toBeCloseTo(69.99, 2);
		expect(values.startWeightKg).toBeCloseTo(80.01, 2);
		expect(values.targetDate).toBeNull();
	});

	it("requires a target within the supported range", async () => {
		const onSubmit = vi.fn();
		render(<GoalForm unit="KG" onSubmit={onSubmit} />);

		fireEvent.change(screen.getByLabelText("Target weight (kg)"), {
			target: { value: "10" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save goal" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"at least 20 kg",
		);
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("shows existing goal values in pounds", () => {
		render(
			<GoalForm
				unit="LB"
				initialValues={{
					targetWeightKg: 70,
					startWeightKg: 80,
					targetDate: "2026-12-31",
				}}
				onSubmit={vi.fn()}
			/>,
		);

		expect(screen.getByLabelText("Target weight (lb)")).toHaveValue(154.3);
		expect(screen.getByLabelText("Start weight (lb, optional)")).toHaveValue(
			176.4,
		);
	});

	it("labels the clear-date button with its action", () => {
		render(
			<GoalForm
				unit="KG"
				initialValues={{ targetDate: "2026-12-31" }}
				onSubmit={vi.fn()}
			/>,
		);

		const clearButton = screen.getByRole("button", {
			name: "Remove target date",
		});
		fireEvent.click(clearButton);

		expect(clearButton).not.toBeInTheDocument();
	});

	it("autofocuses the target field on fine pointers only", async () => {
		const originalMatchMedia = window.matchMedia;
		window.matchMedia = vi.fn().mockImplementation((query: string) => ({
			matches: query.includes("pointer: fine"),
			media: query,
			onchange: null,
			addListener: vi.fn(),
			removeListener: vi.fn(),
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			dispatchEvent: vi.fn(),
		}));

		try {
			render(<GoalForm unit="KG" onSubmit={vi.fn()} />);
			await waitFor(() =>
				expect(screen.getByLabelText("Target weight (kg)")).toHaveFocus(),
			);
		} finally {
			window.matchMedia = originalMatchMedia;
		}
	});

	it("does not autofocus the target field on coarse pointers", () => {
		render(<GoalForm unit="KG" onSubmit={vi.fn()} />);

		expect(screen.getByLabelText("Target weight (kg)")).not.toHaveFocus();
	});
});

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { GoalForm } from "./GoalForm";

describe("GoalForm", () => {
	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it("accepts a decimal comma", async () => {
		const onSubmit = vi.fn().mockResolvedValue(undefined);
		render(<GoalForm unit="KG" onSubmit={onSubmit} />);

		fireEvent.change(screen.getByLabelText("Target weight (kg)"), {
			target: { value: "75,5" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save goal" }));

		await waitFor(() =>
			expect(onSubmit).toHaveBeenCalledWith(
				expect.objectContaining({ targetWeightKg: 75.5 }),
			),
		);
	});

	it("prefills values with a decimal comma in German", () => {
		overwriteGetLocale(() => "de");
		render(
			<GoalForm
				unit="KG"
				initialValues={{ targetWeightKg: 75.5 }}
				onSubmit={vi.fn()}
			/>,
		);

		expect(screen.getByDisplayValue("75,5")).toBeInTheDocument();
	});

	it("rejects text that is not a number", async () => {
		const onSubmit = vi.fn();
		render(<GoalForm unit="KG" onSubmit={onSubmit} />);

		fireEvent.change(screen.getByLabelText("Target weight (kg)"), {
			target: { value: "abc" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save goal" }));

		expect(await screen.findByRole("alert")).toBeInTheDocument();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("hints at a contradicting direction without blocking the save", async () => {
		const onSubmit = vi.fn().mockResolvedValue(undefined);
		render(<GoalForm unit="KG" currentWeightKg={81.5} onSubmit={onSubmit} />);

		fireEvent.change(screen.getByLabelText("Target weight (kg)"), {
			target: { value: "95" },
		});
		expect(screen.getByRole("status")).toHaveTextContent(
			"This target is above your starting weight.",
		);
		fireEvent.click(screen.getByRole("button", { name: "Save goal" }));

		await waitFor(() =>
			expect(onSubmit).toHaveBeenCalledWith(
				expect.objectContaining({ targetWeightKg: 95, type: "CUT" }),
			),
		);
	});

	it("switches to the suggested type and compares with the start weight", () => {
		render(
			<GoalForm
				unit="KG"
				currentWeightKg={100}
				defaultStartWeightKg={80}
				onSubmit={vi.fn()}
			/>,
		);
		fireEvent.change(screen.getByLabelText("Target weight (kg)"), {
			target: { value: "95" },
		});

		fireEvent.click(screen.getByRole("button", { name: 'Switch to "Bulk"' }));

		expect(screen.getByRole("radio", { name: "Bulk" })).toBeChecked();
		expect(screen.queryByRole("status")).not.toBeInTheDocument();
	});

	it("never shows raw server text when saving fails", async () => {
		const onSubmit = vi.fn().mockRejectedValue(new Error("db exploded"));
		render(<GoalForm unit="KG" onSubmit={onSubmit} />);

		fireEvent.change(screen.getByLabelText("Target weight (kg)"), {
			target: { value: "70" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save goal" }));

		const alert = await screen.findByRole("alert");
		expect(alert).not.toHaveTextContent("db exploded");
	});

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

		expect(screen.getByLabelText("Target weight (lb)")).toHaveValue("154.3");
		expect(screen.getByLabelText("Start weight (lb, optional)")).toHaveValue(
			"176.4",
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

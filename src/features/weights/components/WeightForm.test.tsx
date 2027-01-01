import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { todayIso } from "#/lib/dates";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { WeightForm } from "./WeightForm";

describe("WeightForm", () => {
	afterEach(() => {
		overwriteGetLocale(() => "en");
	});
	it("submits kilograms unchanged", async () => {
		const onSubmit = vi.fn().mockResolvedValue(undefined);
		render(<WeightForm unit="KG" onSubmit={onSubmit} />);

		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value: "72.4" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save weight" }));

		await waitFor(() => {
			expect(onSubmit).toHaveBeenCalledWith({
				date: todayIso(),
				weightKg: 72.4,
			});
		});
	});

	it.each(["80,7", "80.7"])("accepts %s as a decimal weight", async (value) => {
		const onSubmit = vi.fn().mockResolvedValue(undefined);
		render(<WeightForm unit="KG" onSubmit={onSubmit} />);
		const input = screen.getByLabelText("Weight (kg)");

		expect(input).toHaveAttribute("type", "text");
		expect(input).toHaveAttribute("inputmode", "decimal");
		fireEvent.change(input, { target: { value } });
		fireEvent.click(screen.getByRole("button", { name: "Save weight" }));

		await waitFor(() =>
			expect(onSubmit).toHaveBeenCalledWith({
				date: todayIso(),
				weightKg: 80.7,
			}),
		);
	});

	it.each(["", "abc", "1,2,3"])("rejects %j as a weight", async (value) => {
		const onSubmit = vi.fn();
		render(<WeightForm unit="KG" onSubmit={onSubmit} />);

		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save weight" }));

		expect(await screen.findByRole("alert")).toBeInTheDocument();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("steps from a comma value and keeps the German format", () => {
		overwriteGetLocale(() => "de");
		render(<WeightForm unit="KG" defaultWeightKg={80.7} onSubmit={vi.fn()} />);
		const input = screen.getByLabelText("Gewicht (kg)");
		expect(input).toHaveValue("80,7");

		fireEvent.change(input, { target: { value: "80,9" } });
		fireEvent.click(screen.getByRole("button", { name: /erhöhen/ }));
		expect(input).toHaveValue("81");
		fireEvent.click(screen.getByRole("button", { name: /verringern/ }));
		expect(input).toHaveValue("80,9");
	});

	it("converts pounds before submitting", async () => {
		const onSubmit = vi.fn().mockResolvedValue(undefined);
		render(<WeightForm unit="LB" onSubmit={onSubmit} />);

		fireEvent.change(screen.getByLabelText("Weight (lb)"), {
			target: { value: "159.6" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Add note" }));
		fireEvent.change(screen.getByLabelText("Note (optional)"), {
			target: { value: "After run" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save weight" }));

		await waitFor(() => expect(onSubmit).toHaveBeenCalled());
		const values = onSubmit.mock.calls[0][0];
		expect(values.weightKg).toBeCloseTo(72.39, 2);
		expect(values.note).toBe("After run");
	});

	it("shows an error for an out-of-range weight", async () => {
		const onSubmit = vi.fn();
		render(<WeightForm unit="KG" onSubmit={onSubmit} />);

		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value: "10" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save weight" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"at least 20 kg",
		);
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("includes an optional photo file", async () => {
		const onSubmit = vi.fn().mockResolvedValue(undefined);
		render(<WeightForm unit="KG" enablePhoto onSubmit={onSubmit} />);

		const file = new File(["image"], "progress.jpg", { type: "image/jpeg" });
		fireEvent.change(screen.getByLabelText("Progress photo (optional)"), {
			target: { files: [file] },
		});
		fireEvent.change(screen.getByLabelText("Weight (kg)"), {
			target: { value: "72" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save weight" }));

		await waitFor(() => expect(onSubmit).toHaveBeenCalled());
		expect(onSubmit.mock.calls[0][0].photoFile).toBe(file);
	});

	it("explains the one-entry-per-day rule in add and edit forms", () => {
		const hint =
			"One weigh-in per day. Adding again for the same day offers to update it.";
		const { rerender } = render(<WeightForm unit="KG" onSubmit={vi.fn()} />);
		expect(screen.getByText(hint)).toBeInTheDocument();

		rerender(
			<WeightForm
				unit="KG"
				initialValues={{ date: "2026-01-01", weightKg: 72.4 }}
				onSubmit={vi.fn()}
			/>,
		);
		expect(screen.getByText(hint)).toBeInTheDocument();
	});

	it("translates the one-entry-per-day hint in German", () => {
		overwriteGetLocale(() => "de");
		render(<WeightForm unit="KG" onSubmit={vi.fn()} />);

		expect(
			screen.getByText(
				"Ein Wiegen pro Tag. Wenn du für denselben Tag erneut einträgst, kannst du den Eintrag aktualisieren.",
			),
		).toBeInTheDocument();
	});

	it("localizes the stepper labels with the display unit", () => {
		const { unmount } = render(<WeightForm unit="LB" onSubmit={vi.fn()} />);

		expect(
			screen.getByRole("button", { name: "Decrease weight by 0.1 lb" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Increase weight by 0.1 lb" }),
		).toBeInTheDocument();
		unmount();

		overwriteGetLocale(() => "de");
		render(<WeightForm unit="KG" onSubmit={vi.fn()} />);

		expect(
			screen.getByRole("button", { name: "Gewicht um 0.1 kg verringern" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Gewicht um 0.1 kg erhöhen" }),
		).toBeInTheDocument();
	});

	it("autofocuses the weight field on fine pointers only", async () => {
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
			render(<WeightForm unit="KG" onSubmit={vi.fn()} />);
			await waitFor(() =>
				expect(screen.getByLabelText("Weight (kg)")).toHaveFocus(),
			);
		} finally {
			window.matchMedia = originalMatchMedia;
		}
	});

	it("does not autofocus the weight field on coarse pointers", () => {
		render(<WeightForm unit="KG" onSubmit={vi.fn()} />);

		expect(screen.getByLabelText("Weight (kg)")).not.toHaveFocus();
	});

	it("focuses the invalid weight field after validation fails", async () => {
		render(<WeightForm unit="KG" onSubmit={vi.fn()} />);
		const input = screen.getByLabelText("Weight (kg)");

		fireEvent.change(input, { target: { value: "10" } });
		input.blur();
		fireEvent.click(screen.getByRole("button", { name: "Save weight" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"at least 20 kg",
		);
		expect(input).toHaveFocus();
	});

	it("focuses the date field when the date is invalid", async () => {
		render(
			<WeightForm
				unit="KG"
				initialValues={{ date: "2999-01-01", weightKg: 70 }}
				onSubmit={vi.fn()}
			/>,
		);

		fireEvent.click(screen.getByRole("button", { name: "Save weight" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Date cannot be in the future",
		);
		expect(screen.getByRole("button", { name: "Date" })).toHaveFocus();
	});

	it("shows initial values in the selected unit", () => {
		render(
			<WeightForm
				unit="LB"
				initialValues={{ date: "2026-01-01", weightKg: 72.4, note: "Morning" }}
				onSubmit={vi.fn()}
				submitLabel="Update"
			/>,
		);

		expect(screen.getByLabelText("Weight (lb)")).toHaveValue("159.6");
		expect(screen.getByLabelText("Note (optional)")).toHaveValue("Morning");
		expect(screen.getByRole("button", { name: "Update" })).toBeInTheDocument();
	});
});

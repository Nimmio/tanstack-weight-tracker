import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { todayIso } from "#/lib/dates";
import { WeightForm } from "./WeightForm";

describe("WeightForm", () => {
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

	it("shows initial values in the selected unit", () => {
		render(
			<WeightForm
				unit="LB"
				initialValues={{ date: "2026-01-01", weightKg: 72.4, note: "Morning" }}
				onSubmit={vi.fn()}
				submitLabel="Update"
			/>,
		);

		expect(screen.getByLabelText("Weight (lb)")).toHaveValue(159.6);
		expect(screen.getByLabelText("Note (optional)")).toHaveValue("Morning");
		expect(screen.getByRole("button", { name: "Update" })).toBeInTheDocument();
	});
});

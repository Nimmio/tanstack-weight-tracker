import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { todayIso } from "#/lib/dates";
import { AppError } from "#/lib/errors";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { WeightForm } from "./WeightForm";

vi.mock("@tanstack/react-router", () => ({
	Link: ({ to, children }: { to: string; children: ReactNode }) => (
		<a href={to}>{children}</a>
	),
}));

describe("WeightForm", () => {
	afterEach(() => {
		overwriteGetLocale(() => "en");
	});
	it("offers to sign in again when the session has expired", async () => {
		const onSubmit = vi
			.fn()
			.mockRejectedValueOnce(new AppError("Unauthorized", "UNAUTHORIZED"))
			.mockRejectedValueOnce(new Error("boom"));
		render(<WeightForm unit="KG" defaultWeightKg={72} onSubmit={onSubmit} />);
		const save = screen.getByRole("button", { name: "Save weight" });

		fireEvent.click(save);
		expect(
			await screen.findByRole("link", { name: "Sign in" }),
		).toHaveAttribute("href", "/login");

		fireEvent.click(save);
		await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
		expect(await screen.findByRole("alert")).toBeInTheDocument();
		expect(
			screen.queryByRole("link", { name: "Sign in" }),
		).not.toBeInTheDocument();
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
		fireEvent.click(screen.getByRole("button", { name: "Note" }));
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
		fireEvent.click(screen.getByRole("button", { name: "Photo" }));
		expect(screen.getByLabelText("Progress photo (optional)")).toHaveFocus();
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
		const hint = "One entry per day.";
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

		expect(screen.getByText("Ein Eintrag pro Tag.")).toBeInTheDocument();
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

	describe("unusual weight", () => {
		const comparisonEntries = [{ date: "2026-01-01", weightKg: 82.6 }];
		const old = { date: "2026-01-02", weightKg: 82.5 };
		const typeWeight = (value: string, unit = "kg") =>
			fireEvent.change(screen.getByLabelText(`Weight (${unit})`), {
				target: { value },
			});
		const press = (name: string) =>
			fireEvent.click(screen.getByRole("button", { name }));

		it("asks first and saves on the second attempt", async () => {
			const onSubmit = vi.fn().mockResolvedValue(undefined);
			render(
				<WeightForm
					unit="KG"
					initialValues={old}
					comparisonEntries={comparisonEntries}
					onSubmit={onSubmit}
				/>,
			);
			typeWeight("28.6");
			expect(screen.queryByRole("alert")).not.toBeInTheDocument();
			press("Save weight");

			expect(await screen.findByRole("alert")).toHaveTextContent(
				"That's 54.0 kg away from your entry on Jan 1, 2026 (82.6 kg).",
			);
			expect(screen.getByLabelText("Weight (kg)")).toHaveAccessibleDescription(
				/54.0 kg/,
			);
			expect(onSubmit).not.toHaveBeenCalled();

			press("Save anyway");
			await waitFor(() =>
				expect(onSubmit).toHaveBeenCalledWith({
					date: "2026-01-02",
					weightKg: 28.6,
				}),
			);
		});

		it("checks again after the weight changed", async () => {
			const onSubmit = vi.fn();
			render(
				<WeightForm
					unit="KG"
					initialValues={old}
					comparisonEntries={comparisonEntries}
					onSubmit={onSubmit}
				/>,
			);
			typeWeight("28.6");
			press("Save weight");
			await screen.findByRole("alert");
			typeWeight("28.7");
			expect(screen.queryByRole("alert")).not.toBeInTheDocument();
			press("Save weight");
			expect(await screen.findByRole("alert")).toBeInTheDocument();
			expect(onSubmit).not.toHaveBeenCalled();
		});

		it("shows the difference in pounds", async () => {
			render(
				<WeightForm
					unit="LB"
					initialValues={old}
					comparisonEntries={comparisonEntries}
					onSubmit={vi.fn()}
				/>,
			);
			typeWeight("63.1", "lb");
			press("Save weight");
			expect(await screen.findByRole("alert")).toHaveTextContent(
				"119.0 lb away from your entry on Jan 1, 2026 (182.1 lb)",
			);
		});

		it("does not question an old outlier when only the note changes", async () => {
			const onSubmit = vi.fn().mockResolvedValue(undefined);
			render(
				<WeightForm
					unit="KG"
					initialValues={{ date: "2026-01-02", weightKg: 28.6, note: "Old" }}
					comparisonEntries={comparisonEntries}
					onSubmit={onSubmit}
				/>,
			);
			fireEvent.change(screen.getByLabelText("Note (optional)"), {
				target: { value: "New" },
			});
			press("Save weight");
			await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		});
	});

	it("moves focus into the note it opens", () => {
		render(<WeightForm unit="KG" onSubmit={vi.fn()} />);
		const button = screen.getByRole("button", { name: "Note" });
		expect(button).toHaveAttribute("aria-expanded", "false");
		fireEvent.click(button);
		expect(button).not.toBeInTheDocument();
		expect(screen.getByLabelText("Note (optional)")).toHaveFocus();
	});

	it("explains a paused save and offers to close", () => {
		render(
			<WeightForm
				unit="KG"
				isSubmitting
				isPaused
				onSubmit={vi.fn()}
				onCancel={vi.fn()}
			/>,
		);
		expect(screen.getByRole("status")).toHaveTextContent("No connection.");
		expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
	});

	it("never shows the raw text of a network error", async () => {
		const onSubmit = vi
			.fn()
			.mockRejectedValue(new TypeError("Failed to fetch"));
		render(<WeightForm unit="KG" defaultWeightKg={80} onSubmit={onSubmit} />);
		fireEvent.click(screen.getByRole("button", { name: "Save weight" }));
		expect(await screen.findByRole("alert")).not.toHaveTextContent(
			"Failed to fetch",
		);
	});

	describe("tape", () => {
		beforeAll(() => {
			Element.prototype.setPointerCapture ??= vi.fn();
		});
		const getTape = () =>
			document.querySelector<HTMLElement>("[data-slot=weight-tape]");
		const drag = (distance: number) => {
			const tape = getTape() as HTMLElement;
			fireEvent.pointerDown(tape, { pointerId: 1, clientX: 200, button: 0 });
			fireEvent.pointerMove(tape, { pointerId: 1, clientX: 200 + distance });
			fireEvent.pointerUp(tape, { pointerId: 1, clientX: 200 + distance });
		};

		it("writes the dragged value with a German comma", () => {
			overwriteGetLocale(() => "de");
			render(
				<WeightForm unit="KG" defaultWeightKg={80.7} onSubmit={vi.fn()} />,
			);
			drag(-20);
			expect(screen.getByLabelText("Gewicht (kg)")).toHaveValue("80,9");
		});

		it("follows valid typing and keeps its place for anything else", () => {
			render(<WeightForm unit="KG" defaultWeightKg={80} onSubmit={vi.fn()} />);
			const input = screen.getByLabelText("Weight (kg)");
			fireEvent.change(input, { target: { value: "90" } });
			expect(getTape()).toHaveTextContent("90");
			fireEvent.change(input, { target: { value: "9000" } });
			expect(input).toHaveValue("9000");
			expect(getTape()).toHaveTextContent("90");
		});

		it("stays away without an earlier weight", () => {
			render(<WeightForm unit="KG" onSubmit={vi.fn()} />);
			fireEvent.change(screen.getByLabelText("Weight (kg)"), {
				target: { value: "80" },
			});
			expect(getTape()).toBeNull();
		});

		it("changes the weight with the arrow and page keys", () => {
			render(
				<WeightForm unit="KG" defaultWeightKg={80.9} onSubmit={vi.fn()} />,
			);
			const input = screen.getByLabelText("Weight (kg)");
			fireEvent.keyDown(input, { key: "ArrowUp" });
			expect(input).toHaveValue("81");
			fireEvent.keyDown(input, { key: "PageDown" });
			expect(input).toHaveValue("80");
			fireEvent.keyDown(input, { key: "ArrowDown" });
			expect(input).toHaveValue("79.9");
		});

		it("clears the unusual-weight warning when dragged", async () => {
			render(
				<WeightForm
					unit="KG"
					defaultWeightKg={28.6}
					comparisonEntries={[{ date: "2026-01-01", weightKg: 82.6 }]}
					onSubmit={vi.fn()}
				/>,
			);
			fireEvent.click(screen.getByRole("button", { name: "Save weight" }));
			await screen.findByRole("alert");
			drag(-10);
			expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		});
	});
});

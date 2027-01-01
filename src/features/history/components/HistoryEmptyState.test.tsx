import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HistoryEmptyState } from "./HistoryEmptyState";

vi.mock("#/features/weights/components/AddWeightButton", () => ({
	AddWeightButton: () => <button type="button">Add weight</button>,
}));

describe("HistoryEmptyState", () => {
	it("shows a filter-specific message and reset action for an active month", () => {
		const onResetFilter = vi.fn();
		render(<HistoryEmptyState filterActive onResetFilter={onResetFilter} />);

		expect(screen.getByText("No entries in this month")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Reset filter" }));
		expect(onResetFilter).toHaveBeenCalledOnce();
	});

	it("shows the first-entry CTA for a completely empty history", () => {
		render(<HistoryEmptyState filterActive={false} onResetFilter={vi.fn()} />);

		expect(screen.getByText("No entries yet")).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Add weight" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Reset filter" }),
		).not.toBeInTheDocument();
	});
});

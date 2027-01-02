import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HistoryToolbar } from "./HistoryToolbar";

vi.mock("#/features/weights/components/ImportWeightsButton", () => ({
	ImportWeightsButton: () => <button type="button">Import CSV</button>,
}));

describe("HistoryToolbar", () => {
	const renderToolbar = (
		overrides: Partial<Parameters<typeof HistoryToolbar>[0]> = {},
	) => {
		const props = {
			month: "all",
			onMonthChange: vi.fn(),
			months: ["2026-01"],
			newestFirst: true,
			onSortChange: vi.fn(),
			onExportCsv: vi.fn(),
			exportDisabled: false,
			...overrides,
		};
		render(<HistoryToolbar {...props} />);
		return props;
	};

	it("shows visible labels and uses them for the select accessible names", () => {
		renderToolbar();

		expect(screen.getByText("Month")).toBeInTheDocument();
		expect(screen.getByText("Sort order")).toBeInTheDocument();
		expect(screen.getByRole("combobox", { name: "Month" })).toBeInTheDocument();
		expect(
			screen.getByRole("combobox", { name: "Sort order" }),
		).toBeInTheDocument();
	});

	it("stacks selects full width on narrow screens and fixes their width from sm", () => {
		const { container } = render(
			<HistoryToolbar
				month="all"
				onMonthChange={vi.fn()}
				months={["2026-01"]}
				newestFirst
				onSortChange={vi.fn()}
				onExportCsv={vi.fn()}
				exportDisabled={false}
			/>,
		);

		const root = container.firstElementChild;
		expect(root).toHaveClass("grid", "sm:flex");
		for (const name of ["Month", "Sort order"]) {
			expect(screen.getByRole("combobox", { name })).toHaveClass(
				"w-full",
				"sm:w-44",
			);
		}
	});

	it("puts both filters in one row from 360 px", () => {
		renderToolbar();

		const month = screen.getByRole("combobox", { name: "Month" });
		const filter = month.parentElement;
		const root = filter?.parentElement;
		expect(root).toHaveClass("min-[360px]:grid-cols-2");
		expect(
			screen.getByRole("button", { name: "Export CSV" }).parentElement,
		).toHaveClass("min-[360px]:col-span-2");
	});

	it("keeps import and export actions and calls export when enabled", () => {
		const props = renderToolbar();

		expect(
			screen.getByRole("button", { name: "Import CSV" }),
		).toBeInTheDocument();
		const exportButton = screen.getByRole("button", {
			name: "Export CSV",
		});
		fireEvent.click(exportButton);

		expect(props.onExportCsv).toHaveBeenCalledOnce();
	});

	it("disables export when there is nothing to export", () => {
		renderToolbar({ exportDisabled: true });

		expect(screen.getByRole("button", { name: "Export CSV" })).toBeDisabled();
	});
});

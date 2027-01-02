import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppearanceSection } from "./AppearanceSection";

const mocks = vi.hoisted(() => ({
	setLocale: vi.fn(),
	setThemeMode: vi.fn(),
	updateUnit: vi.fn(),
	updateLocale: vi.fn(),
	showBmi: true,
}));

vi.mock("#/features/settings/queries", () => ({
	useSettings: () => ({
		data: { heightCm: 175, weightUnit: "KG", showBmi: mocks.showBmi },
	}),
	useWeightUnit: () => "KG",
	useUpdateWeightUnit: () => ({
		mutate: mocks.updateUnit,
		isPending: false,
	}),
	useUpdateLocale: () => ({
		mutate: mocks.updateLocale,
	}),
}));

vi.mock("#/paraglide/runtime", async (importOriginal) => {
	const actual = await importOriginal<typeof import("#/paraglide/runtime")>();
	return {
		...actual,
		getLocale: () => "en",
		setLocale: mocks.setLocale,
	};
});

vi.mock("#/lib/theme", async (importOriginal) => {
	const actual = await importOriginal<typeof import("#/lib/theme")>();
	return {
		...actual,
		getInitialMode: () => "auto",
		setThemeMode: mocks.setThemeMode,
	};
});

vi.mock("./HeightForm", () => ({
	HeightForm: () => <div>Height form</div>,
}));

vi.mock("./UnitToggle", () => ({
	UnitToggle: ({
		value,
		onChange,
	}: {
		value: string;
		onChange: (next: string) => void;
	}) => (
		<div>
			<span>Unit {value}</span>
			<button type="button" onClick={() => onChange("LB")}>
				Switch unit
			</button>
		</div>
	),
}));

describe("AppearanceSection", () => {
	beforeEach(() => {
		mocks.setLocale.mockReset();
		mocks.setLocale.mockResolvedValue(undefined);
		mocks.setThemeMode.mockReset();
		mocks.updateUnit.mockReset();
		mocks.updateLocale.mockReset();
		mocks.showBmi = true;
	});

	it("asks for the height only while the BMI is shown", () => {
		const { unmount } = render(<AppearanceSection />);
		expect(screen.getByText("Height form")).toBeInTheDocument();
		unmount();

		mocks.showBmi = false;
		render(<AppearanceSection />);
		expect(screen.queryByText("Height form")).not.toBeInTheDocument();
	});

	it("renders a titled section with all appearance controls", () => {
		render(<AppearanceSection />);

		expect(
			screen.getByRole("heading", {
				level: 2,
				name: "Appearance & units",
			}),
		).toBeInTheDocument();
		expect(
			screen.getByText("Weight unit, height, language, and theme."),
		).toBeInTheDocument();
		expect(screen.getByText("Unit KG")).toBeInTheDocument();
		expect(screen.getByText("Height form")).toBeInTheDocument();
	});

	it("groups all four settings as rows of one card", () => {
		const { container } = render(<AppearanceSection />);

		expect(container.querySelectorAll('[data-slot="card"]')).toHaveLength(1);
		expect(screen.getByText("Units")).toBeInTheDocument();
		expect(screen.getByText("Language")).toBeInTheDocument();
		expect(screen.getByText("Theme")).toBeInTheDocument();
	});

	it("switches the language immediately with a radiogroup and no saved toast", () => {
		render(<AppearanceSection />);

		expect(
			screen.getByRole("radiogroup", { name: "Language" }),
		).toBeInTheDocument();
		const english = screen.getByRole("radio", { name: "English" });
		const german = screen.getByRole("radio", { name: "Deutsch" });
		expect(english).toHaveAttribute("aria-checked", "true");
		expect(german).toHaveAttribute("aria-checked", "false");

		fireEvent.click(german);

		expect(mocks.setLocale).toHaveBeenCalledWith("de");
		expect(mocks.updateLocale).toHaveBeenCalledWith({ locale: "de" });
		// Switching reloads the page, so the save has to start first.
		expect(mocks.updateLocale.mock.invocationCallOrder[0]).toBeLessThan(
			mocks.setLocale.mock.invocationCallOrder[0],
		);
		expect(german).toHaveAttribute("aria-checked", "true");
		expect(english).toHaveAttribute("aria-checked", "false");
	});

	it("keeps the language switch working when persisting fails", () => {
		mocks.updateLocale.mockImplementation(() => {
			throw new Error("offline");
		});
		render(<AppearanceSection />);

		fireEvent.click(screen.getByRole("radio", { name: "Deutsch" }));

		expect(mocks.setLocale).toHaveBeenCalledWith("de");
		expect(screen.getByRole("radio", { name: "Deutsch" })).toHaveAttribute(
			"aria-checked",
			"true",
		);
	});

	it("switches the theme immediately with a radiogroup and no saved toast", () => {
		render(<AppearanceSection />);

		expect(
			screen.getByRole("radiogroup", { name: "Theme" }),
		).toBeInTheDocument();
		const dark = screen.getByRole("radio", { name: "Dark" });
		expect(dark).toHaveAttribute("aria-checked", "false");

		fireEvent.click(dark);

		expect(mocks.setThemeMode).toHaveBeenCalledWith("dark");
		expect(dark).toHaveAttribute("aria-checked", "true");
	});

	it("updates the unit", () => {
		render(<AppearanceSection />);

		fireEvent.click(screen.getByRole("button", { name: "Switch unit" }));

		expect(mocks.updateUnit).toHaveBeenCalledWith({ weightUnit: "LB" });
	});
});

import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { Calendar } from "./calendar";

describe("Calendar", () => {
	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it("renders the English month name and ISO data-day values", () => {
		const { container } = render(
			<Calendar mode="single" defaultMonth={new Date(2026, 0, 15)} />,
		);

		expect(screen.getByText("January 2026")).toBeInTheDocument();
		expect(
			container.querySelector('[data-day="2026-01-15"]'),
		).toBeInTheDocument();
	});

	it("renders the German month name for the German locale", () => {
		overwriteGetLocale(() => "de");
		render(<Calendar mode="single" defaultMonth={new Date(2026, 0, 15)} />);

		expect(screen.getByText("Januar 2026")).toBeInTheDocument();
	});
});

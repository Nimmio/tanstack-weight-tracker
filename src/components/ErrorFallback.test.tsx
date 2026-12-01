import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ErrorFallback, NotFound } from "./ErrorFallback";

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
		<a href={to}>{children}</a>
	),
}));

describe("ErrorFallback", () => {
	it("shows the error message and retries", () => {
		const reset = vi.fn();
		render(<ErrorFallback error={new Error("Boom")} reset={reset} />);

		expect(screen.getByText("Boom")).toBeInTheDocument();
		screen.getByRole("button", { name: "Try again" }).click();
		expect(reset).toHaveBeenCalled();
	});
});

describe("NotFound", () => {
	it("links back to the dashboard", () => {
		render(<NotFound />);

		expect(
			screen.getByRole("link", { name: "Go to dashboard" }),
		).toHaveAttribute("href", "/");
	});
});

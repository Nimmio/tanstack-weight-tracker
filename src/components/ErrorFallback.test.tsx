import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "#/lib/errors";
import { ErrorFallback, NotFound } from "./ErrorFallback";

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
		<a href={to}>{children}</a>
	),
}));

describe("ErrorFallback", () => {
	it("shows a safe app error message and retries", () => {
		const reset = vi.fn();
		render(
			<ErrorFallback
				error={
					new AppError("An entry for this date already exists", "CONFLICT")
				}
				reset={reset}
			/>,
		);

		expect(
			screen.getByText("An entry for this date already exists"),
		).toBeInTheDocument();
		screen.getByRole("button", { name: "Try again" }).click();
		expect(reset).toHaveBeenCalled();
	});

	it("hides unexpected error details", () => {
		render(<ErrorFallback error={new Error("Prisma P2002 secret table")} />);

		expect(
			screen.getByText("An unexpected error occurred. Please try again."),
		).toBeInTheDocument();
		expect(
			screen.queryByText("Prisma P2002 secret table"),
		).not.toBeInTheDocument();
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

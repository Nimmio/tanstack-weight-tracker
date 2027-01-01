import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChunkErrorBoundary } from "./ChunkErrorBoundary";

let shouldThrow = true;

function ThrowingChild() {
	if (shouldThrow) {
		throw new Error("Failed to fetch dynamically imported module");
	}
	return <div>Loaded section</div>;
}

describe("ChunkErrorBoundary", () => {
	afterEach(() => {
		shouldThrow = true;
	});

	it("shows a local fallback and renders the children again on retry", () => {
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);

		render(
			<ChunkErrorBoundary>
				<ThrowingChild />
			</ChunkErrorBoundary>,
		);

		expect(screen.getByRole("alert")).toHaveTextContent(
			"This section couldn't load",
		);
		expect(screen.queryByText("Loaded section")).not.toBeInTheDocument();

		shouldThrow = false;
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));

		expect(screen.getByText("Loaded section")).toBeInTheDocument();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		consoleError.mockRestore();
	});
});

import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Footer from "./Footer";

describe("Footer", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("shows the injected version as the only release link", () => {
		vi.stubGlobal("__APP_VERSION__", "0.3.0");

		render(<Footer />);

		const footer = screen.getByRole("contentinfo");
		expect(footer.textContent?.split("Weight Tracker")).toHaveLength(2);
		expect(footer).toHaveTextContent("v0.3.0");
		const link = screen.getByRole("link", { name: "Release v0.3.0" });
		expect(link).toHaveTextContent("v0.3.0");
		expect(link).toHaveAttribute(
			"href",
			"https://github.com/Nimmio/tanstack-weight-tracker/releases/tag/v0.3.0",
		);
		expect(link).toHaveAttribute("rel", "noreferrer noopener");
		expect(link).toHaveAttribute("target", "_blank");
		expect(footer).toHaveTextContent("opens in a new tab");
	});

	it("falls back to a dev marker without a link when no version is injected", () => {
		vi.stubGlobal("__APP_VERSION__", undefined);

		render(<Footer />);

		expect(screen.getByText("dev")).toBeInTheDocument();
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
	});
});

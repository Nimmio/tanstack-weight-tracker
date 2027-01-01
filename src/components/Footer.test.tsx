import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Footer from "./Footer";

describe("Footer", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("shows the injected app version and links to its release tag", () => {
		vi.stubGlobal("__APP_VERSION__", "0.2.0");

		render(<Footer />);

		expect(screen.getByRole("contentinfo")).toHaveTextContent(
			"Weight Tracker v0.2.0",
		);
		const link = screen.getByRole("link", { name: "v0.2.0" });
		expect(link).toHaveAttribute(
			"href",
			"https://github.com/Nimmio/tanstack-weight-tracker/releases/tag/v0.2.0",
		);
		expect(link).toHaveAttribute("rel", "noreferrer noopener");
		expect(link).toHaveAttribute("target", "_blank");
	});

	it("falls back to a dev marker without a link when no version is injected", () => {
		vi.stubGlobal("__APP_VERSION__", undefined);

		render(<Footer />);

		expect(screen.getByText(/Weight Tracker dev/)).toBeInTheDocument();
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
	});
});

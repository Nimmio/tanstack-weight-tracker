import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SettingsSection } from "./SettingsSection";

describe("SettingsSection", () => {
	it("renders a level-two heading, description, and children", () => {
		render(
			<SettingsSection
				id="demo"
				title="Demo section"
				description="Short description"
			>
				<p>Section content</p>
			</SettingsSection>,
		);

		const heading = screen.getByRole("heading", {
			level: 2,
			name: "Demo section",
		});
		expect(heading).toBeInTheDocument();
		expect(screen.getByText("Short description")).toBeInTheDocument();
		expect(screen.getByText("Section content")).toBeInTheDocument();
		expect(
			screen.getByRole("region", { name: "Demo section" }),
		).toHaveAttribute("id", "demo");
	});
});

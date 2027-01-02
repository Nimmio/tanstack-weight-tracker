import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SettingsDisclosure } from "./SettingsDisclosure";

describe("SettingsDisclosure", () => {
	it("starts closed and opens from its focusable summary", () => {
		render(
			<SettingsDisclosure title="Change password">
				<p>Content</p>
			</SettingsDisclosure>,
		);

		const summary = screen.getByText("Change password").closest("summary");
		const details = summary?.closest("details");
		expect(details).not.toHaveAttribute("open");
		expect(screen.getByText("Content")).not.toBeVisible();

		summary?.focus();
		expect(summary).toHaveFocus();
		// Native summary elements turn Enter and Space into a click.
		fireEvent.click(summary as HTMLElement);

		expect(details).toHaveAttribute("open");
		expect(screen.getByText("Content")).toBeVisible();
	});
});

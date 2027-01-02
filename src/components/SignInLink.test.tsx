import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "#/lib/errors";
import { SignInLink } from "./SignInLink";

vi.mock("@tanstack/react-router", () => ({
	Link: ({
		to,
		reloadDocument,
		children,
		...props
	}: {
		to: string;
		reloadDocument?: boolean;
		children: ReactNode;
	}) => (
		<a {...props} href={to} data-reload={String(Boolean(reloadDocument))}>
			{children}
		</a>
	),
}));

describe("SignInLink", () => {
	it("links to the login page with a full reload after a session expired", () => {
		render(<SignInLink error={new AppError("Signed out", "UNAUTHORIZED")} />);

		const link = screen.getByRole("link", { name: "Sign in" });
		expect(link).toHaveAttribute("href", "/login");
		expect(link).toHaveAttribute("data-reload", "true");
	});

	it.each([
		["another app error", new AppError("Invalid password", "INVALID")],
		["a plain error", new Error("Signed out")],
		["no error", null],
	])("renders nothing for %s", (_name, error) => {
		const { container } = render(<SignInLink error={error} />);

		expect(container).toBeEmptyDOMElement();
	});
});

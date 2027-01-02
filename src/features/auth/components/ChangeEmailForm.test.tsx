import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "#/lib/errors";
import { ChangeEmailForm } from "./ChangeEmailForm";

const mocks = vi.hoisted(() => ({
	requestEmailChange: vi.fn(),
}));

vi.mock("../server/account", () => ({
	requestEmailChange: mocks.requestEmailChange,
}));

describe("ChangeEmailForm", () => {
	beforeEach(() => {
		mocks.requestEmailChange.mockReset();
		mocks.requestEmailChange.mockResolvedValue({ requested: true });
	});

	it("explains when email is not configured", () => {
		render(<ChangeEmailForm emailConfigured={false} />);

		expect(
			screen.getByText(/Email is not configured on this server/),
		).toBeInTheDocument();
		expect(screen.queryByLabelText("New email")).not.toBeInTheDocument();
	});

	it("requests a confirmation link after re-entering the password", async () => {
		render(<ChangeEmailForm emailConfigured />);

		fireEvent.change(screen.getByLabelText("New email"), {
			target: { value: "  New@Example.com " },
		});
		fireEvent.change(screen.getByLabelText("Current password"), {
			target: { value: "correct-horse-battery" },
		});
		fireEvent.click(
			screen.getByRole("button", { name: "Send confirmation link" }),
		);

		await waitFor(() => {
			expect(mocks.requestEmailChange).toHaveBeenCalledWith({
				data: {
					newEmail: "new@example.com",
					currentPassword: "correct-horse-battery",
				},
			});
		});
		expect(
			await screen.findByText("Check the new address for a confirmation link."),
		).toBeInTheDocument();
	});

	it("links a validation error to the invalid field and focuses it", () => {
		render(<ChangeEmailForm emailConfigured />);

		fireEvent.click(
			screen.getByRole("button", { name: "Send confirmation link" }),
		);

		const input = screen.getByLabelText("New email");
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAttribute("aria-describedby", "change-email-error");
		expect(input).toHaveFocus();
		expect(screen.getByRole("alert")).toHaveAttribute(
			"id",
			"change-email-error",
		);
	});

	it("focuses the password field when only the password is missing", () => {
		render(<ChangeEmailForm emailConfigured />);

		fireEvent.change(screen.getByLabelText("New email"), {
			target: { value: "new@example.com" },
		});
		fireEvent.click(
			screen.getByRole("button", { name: "Send confirmation link" }),
		);

		const password = screen.getByLabelText("Current password");
		expect(password).toHaveAttribute("aria-invalid", "true");
		expect(password).toHaveAttribute("aria-describedby", "change-email-error");
		expect(password).toHaveFocus();
	});

	it("shows server errors such as an email already in use", async () => {
		mocks.requestEmailChange.mockRejectedValue(
			new AppError("Email already in use", "CONFLICT"),
		);
		render(<ChangeEmailForm emailConfigured />);

		fireEvent.change(screen.getByLabelText("New email"), {
			target: { value: "taken@example.com" },
		});
		fireEvent.change(screen.getByLabelText("Current password"), {
			target: { value: "correct-horse-battery" },
		});
		fireEvent.click(
			screen.getByRole("button", { name: "Send confirmation link" }),
		);

		expect(
			await screen.findByText("That email is already in use."),
		).toBeInTheDocument();
	});
});
